"use client";

import React, { useState, useRef } from "react";
import {
  UploadCloud,
  X,
  CheckCircle2,
  Loader2,
  RefreshCw,
  FileText,
  Download,
  ExternalLink,
} from "lucide-react";

export interface DocumentUploadInputProps {
  value?: string;
  onChange: (url: string) => void;
  label?: string;
  helperText?: string;
  hint?: string;
  accept?: string;
  maxSizeMB?: number;
  placeholder?: string;
  disabled?: boolean;
}

export function DocumentUploadInput({
  value = "",
  onChange,
  label = "Curriculum Vitae (CV) - Dokumen PDF",
  helperText,
  hint,
  accept = "application/pdf,.pdf",
  maxSizeMB = 10,
  placeholder,
  disabled = false,
}: DocumentUploadInputProps) {
  const effectiveHelperText =
    helperText || hint || placeholder || `Format PDF · Maksimal ${maxSizeMB} MB`;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const uploadPdfFile = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const formData = new FormData();
      formData.append("file", file);

      xhr.open("POST", "/api/cv", true);

      if (xhr.upload) {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            const percent = Math.round((e.loaded / e.total) * 100);
            setUploadProgress(percent);
          }
        };
      }

      xhr.onload = () => {
        try {
          const res = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300 && res.url) {
            resolve(res.url);
          } else {
            reject(new Error(res.error || `Upload gagal (${xhr.status})`));
          }
        } catch {
          reject(new Error(`Gagal memproses respon server (${xhr.status})`));
        }
      };

      xhr.onerror = () => {
        reject(new Error("Koneksi gagal saat mengunggah file. Coba lagi."));
      };

      xhr.send(formData);
    });
  };

  const handleFileProcess = async (file: File) => {
    if (!file) return;
    setErrorMessage(null);

    // Validate type
    const isPdf =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      const msg = "Hanya file berekstensi PDF yang diperbolehkan.";
      setErrorMessage(msg);
      alert(msg);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    // Validate size
    if (file.size > maxSizeMB * 1024 * 1024) {
      const actualMB = (file.size / (1024 * 1024)).toFixed(1);
      const msg = `Ukuran file (${actualMB} MB) melebihi batas maksimal ${maxSizeMB} MB.`;
      setErrorMessage(msg);
      alert(msg);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    try {
      setIsUploading(true);
      setUploadProgress(0);

      const uploadedUrl = await uploadPdfFile(file);
      onChange(uploadedUrl);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat mengunggah PDF.";
      setErrorMessage(msg);
      alert(msg);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileProcess(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!disabled && !isUploading) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled || isUploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileProcess(file);
  };

  const getFileName = (url: string) => {
    if (!url) return "";
    if (url.startsWith("/api/cv")) return "CV-ATS-Haikal.pdf";
    try {
      const parsed = new URL(url, "http://dummy.local");
      const name = decodeURIComponent(parsed.pathname.split("/").pop() || "");
      return name || "Dokumen-CV.pdf";
    } catch {
      return url.split("/").pop() || "Dokumen-CV.pdf";
    }
  };

  const downloadUrl = value.startsWith("/api/cv")
    ? (value.includes("?") ? `${value}&download=1` : `${value}?download=1`)
    : value;

  return (
    <div className="space-y-2 w-full">
      {label && (
        <div className="flex items-center justify-between text-xs font-semibold text-white/80">
          <span>{label}</span>
          {value && (
            <span className="text-[11px] font-medium text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> File Tersedia
            </span>
          )}
        </div>
      )}

      {value ? (
        <div className="relative rounded-2xl border border-white/10 overflow-hidden bg-white/[0.03] p-4 flex items-center gap-3.5 shadow-sm group hover:border-white/20 transition-all">
          <div className="w-12 h-12 rounded-xl bg-red-500/10 text-red-400 flex items-center justify-center shrink-0 border border-red-500/20">
            <FileText className="w-6 h-6" />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs font-semibold text-white truncate">
              {getFileName(value)}
            </p>
            <div className="flex items-center gap-3 text-[11px] text-white/50">
              <a
                href={downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="text-red-400 hover:text-red-300 hover:underline flex items-center gap-1 font-medium transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Unduh Dokumen
              </a>
              <a
                href={value}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white flex items-center gap-1 transition-colors"
              >
                <ExternalLink className="w-3 h-3" /> Preview
              </a>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled || isUploading}
              className="p-2 rounded-xl text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
              title="Ganti File"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onChange("")}
              disabled={disabled || isUploading}
              className="p-2 rounded-xl text-white/50 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-40"
              title="Hapus File"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => {
            if (!disabled && !isUploading) fileInputRef.current?.click();
          }}
          className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2.5 ${
            isDragging
              ? "border-red-500 bg-red-500/10 scale-[0.99]"
              : "border-white/10 hover:border-red-500/40 hover:bg-white/[0.04] bg-white/[0.02]"
          } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={accept}
            onChange={handleFileChange}
            className="hidden"
            disabled={disabled || isUploading}
          />

          {isUploading ? (
            <div className="flex flex-col items-center gap-2 py-2">
              <Loader2 className="w-7 h-7 text-red-500 animate-spin" />
              <div className="space-y-1.5 text-center">
                <span className="text-xs font-semibold text-white">
                  Mengunggah dokumen PDF... {uploadProgress}%
                </span>
                <div className="w-44 h-1.5 bg-white/10 rounded-full overflow-hidden border border-white/10">
                  <div
                    className="h-full bg-red-500 transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="w-11 h-11 rounded-2xl bg-red-500/10 text-red-400 flex items-center justify-center border border-red-500/20">
                <UploadCloud className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-white">
                  Tarik & letakkan file CV (PDF) di sini atau{" "}
                  <span className="text-red-400 underline underline-offset-2">Pilih File</span>
                </p>
                <p className="text-[11px] text-white/40">{effectiveHelperText}</p>
              </div>
            </>
          )}
        </div>
      )}

      {errorMessage && (
        <p className="text-[11px] text-red-400 mt-1">{errorMessage}</p>
      )}
    </div>
  );
}

