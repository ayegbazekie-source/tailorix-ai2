import React, { useRef, useState } from 'react';
import { Upload, Sparkles, Loader2 } from 'lucide-react';

export default function ImageUploader({ onImageSelect, onAnalyze, isLoading = false }) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [preview, setPreview] = useState('');

  const processFile = (file) => {
    if (!file || !file.type?.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const data = String(reader.result || '');
      setSelectedFile(file);
      setPreview(data);
      onImageSelect?.(data);
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (event) => {
    processFile(event.target.files?.[0]);
    event.target.value = '';
  };

  const handleAnalyze = (event) => {
    event?.stopPropagation();
    if (!preview || isLoading) return;
    onAnalyze?.(preview);
  };

  return (
    <div className="max-w-xl mx-auto my-4 space-y-3">
      <div
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
        onDragLeave={(event) => { event.preventDefault(); setIsDragging(false); }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          processFile(event.dataTransfer.files?.[0]);
        }}
        className={`border-2 border-dashed bg-[#131417]/80 hover:bg-[#18191D] rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all group ${isDragging ? 'border-[#C5A059] bg-[#C5A059]/10 scale-[1.01]' : 'border-[#28292E] hover:border-[#C5A059]/50'}`}
      >
        <input ref={fileInputRef} type="file" onChange={handleFileChange} accept="image/*" className="hidden" />
        {preview ? (
          <img src={preview} alt="Primary garment reference" className="w-full max-h-64 object-contain rounded-xl mb-3" />
        ) : (
          <div className="w-12 h-12 rounded-xl bg-[#C5A059]/10 text-[#E5C07B] flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
            {isLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
          </div>
        )}
        <h3 className="text-sm font-semibold text-[#EDEDF0] mb-1">
          {isLoading ? 'AI Deconstructing Garment Architecture...' : selectedFile ? selectedFile.name : 'Upload one primary garment photo'}
        </h3>
        <p className="text-[11px] text-[#B9BAC1] max-w-sm mb-3">
          Start with one clear view. You can add optional supporting angles later from Reconstruction.
        </p>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C5A059] hover:bg-[#D4AF37] text-slate-950 font-semibold text-xs shadow-md shadow-[#C5A059]/20">
          <Upload className="w-3.5 h-3.5" />
          <span>{selectedFile ? 'Replace primary photo' : 'Choose or Drop Photo'}</span>
        </span>
      </div>
      {preview && (
        <div className="flex justify-end">
          <button type="button" disabled={isLoading} onClick={handleAnalyze} className="px-4 py-2 bg-[#C5A059] hover:bg-[#D4AF37] disabled:opacity-50 text-slate-950 font-semibold text-xs rounded-xl shadow-lg flex items-center gap-2">
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{isLoading ? 'Analysing…' : 'Analyse primary photo'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
