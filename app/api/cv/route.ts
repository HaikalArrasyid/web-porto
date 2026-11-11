import { NextRequest, NextResponse } from "next/server";
import { getAdminFirestore } from "@/lib/firebase-admin";
import fs from "fs";
import path from "path";

const CHUNK_SIZE = 600 * 1024; // 600KB chunks for Firestore docs

// ─── GET /api/cv ─────────────────────────────────────────────────────────────
// Serves the CV PDF with proper headers for inline preview or attachment download
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const isDownload = searchParams.get("download") === "1" || searchParams.get("download") === "true";

    const adminDb = getAdminFirestore();
    let pdfBuffer: Buffer | null = null;
    let fileName = "CV-ATS-Haikal.pdf";

    // 1. Try to fetch from Firestore
    if (adminDb) {
      try {
        const metaDoc = await adminDb.doc("settings/cv_file").get();
        if (metaDoc.exists) {
          const data = metaDoc.data();
          if (data) {
            fileName = data.fileName || fileName;

            // Direct base64 (small file)
            if (data.dataBase64) {
              pdfBuffer = Buffer.from(data.dataBase64, "base64");
            } 
            // Chunked (large file)
            else if (data.chunkCount && data.chunkCount > 0) {
              const chunkSnap = await adminDb.collection("settings/cv_file/chunks").orderBy("index").get();
              const base64Parts = chunkSnap.docs.map(d => d.data().content || "");
              pdfBuffer = Buffer.from(base64Parts.join(""), "base64");
            }
          }
        }
      } catch (err) {
        console.error("[api/cv] Error fetching from Firestore:", err);
      }
    }

    // 2. Fallback to local files in public/assets if not found in Firestore
    if (!pdfBuffer || pdfBuffer.length === 0) {
      const candidates = [
        path.join(process.cwd(), "public", "assets", "CV-ATS-Haikal.pdf"),
        path.join(process.cwd(), "public", "assets", "CV-ATS Haikal.pdf"),
      ];

      for (const p of candidates) {
        if (fs.existsSync(p)) {
          pdfBuffer = fs.readFileSync(p);
          break;
        }
      }
    }

    if (!pdfBuffer || pdfBuffer.length === 0) {
      return NextResponse.json({ error: "CV document not found" }, { status: 404 });
    }

    // Sanitize filename for header
    const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const disposition = isDownload ? "attachment" : "inline";

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="${safeFileName}"`,
        "Content-Length": pdfBuffer.length.toString(),
        "Cache-Control": "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (err) {
    console.error("[api/cv] GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ─── POST /api/cv ────────────────────────────────────────────────────────────
// Uploads a new CV PDF, saves to Firestore and local disk fallback, updates profile
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "File tidak ditemukan." }, { status: 400 });
    }

    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      return NextResponse.json({ error: "Format file tidak valid. Harap unggah file berekstensi .pdf" }, { status: 400 });
    }

    // Max 10MB
    const MAX_BYTES = 10 * 1024 * 1024;
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Ukuran file terlalu besar. Maksimal 10 MB." }, { status: 413 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const base64 = buffer.toString("base64");

    // 1. Save to Firestore via Admin SDK
    const adminDb = getAdminFirestore();
    if (adminDb) {
      const cvRef = adminDb.doc("settings/cv_file");
      
      if (base64.length <= 800 * 1024) {
        // Fits in single document
        await cvRef.set({
          fileName: file.name,
          fileSize: file.size,
          mimeType: "application/pdf",
          updatedAt: Date.now(),
          dataBase64: base64,
          chunkCount: 1,
        });

        // Delete any old chunks
        const oldChunks = await adminDb.collection("settings/cv_file/chunks").get();
        const batch = adminDb.batch();
        oldChunks.forEach(doc => batch.delete(doc.ref));
        await batch.commit();
      } else {
        // Store in chunks
        const chunks: string[] = [];
        for (let i = 0; i < base64.length; i += CHUNK_SIZE) {
          chunks.push(base64.slice(i, i + CHUNK_SIZE));
        }

        await cvRef.set({
          fileName: file.name,
          fileSize: file.size,
          mimeType: "application/pdf",
          updatedAt: Date.now(),
          dataBase64: null,
          chunkCount: chunks.length,
        });

        // Overwrite chunks
        const chunksRef = adminDb.collection("settings/cv_file/chunks");
        const oldChunks = await chunksRef.get();
        const batch = adminDb.batch();
        oldChunks.forEach(doc => batch.delete(doc.ref));

        chunks.forEach((chunk, index) => {
          const docRef = chunksRef.doc(`chunk_${index}`);
          batch.set(docRef, { index, content: chunk });
        });
        await batch.commit();
      }

      // Update settings/profile cvUrl to point to /api/cv
      await adminDb.doc("settings/profile").set(
        { cvUrl: "/api/cv" },
        { merge: true }
      );
    }

    // 2. Also save to local public/assets if writable
    try {
      const assetsDir = path.join(process.cwd(), "public", "assets");
      if (!fs.existsSync(assetsDir)) {
        fs.mkdirSync(assetsDir, { recursive: true });
      }
      fs.writeFileSync(path.join(assetsDir, "CV-ATS-Haikal.pdf"), buffer);
      fs.writeFileSync(path.join(assetsDir, "CV-ATS Haikal.pdf"), buffer);
    } catch (fsErr) {
      console.warn("[api/cv] Local disk write skipped (likely read-only serverless):", fsErr);
    }

    return NextResponse.json({
      success: true,
      url: `/api/cv?v=${Date.now()}`,
      fileName: file.name,
      fileSize: file.size,
    });
  } catch (err: unknown) {
    console.error("[api/cv] POST upload error:", err);
    const msg = err instanceof Error ? err.message : "Gagal mengunggah file.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

