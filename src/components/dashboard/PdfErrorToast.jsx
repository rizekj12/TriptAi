import React from "react";

// Shown when a trip's PDF couldn't be made; `pdf` is useDownloadPdf()'s mutation
export default function PdfErrorToast({ pdf }) {
  if (!pdf.isError) return null;
  return (
    <div role="alert" className="fixed bottom-24 left-1/2 z-50 flex max-w-md -translate-x-1/2 items-center gap-3 rounded-xl bg-red-500 px-4 py-3 text-sm text-white shadow-2xl sm:bottom-6">
      <span>Couldn't create the PDF: {pdf.error.message}</span>
      <button onClick={() => pdf.reset()} className="font-semibold underline">Dismiss</button>
    </div>
  );
}
