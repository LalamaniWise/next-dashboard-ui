"use client";

// Opens the browser's print dialog, where the page can also be saved as a PDF
const PrintButton = ({ label = "Print or save as PDF" }: { label?: string }) => (
  <button type="button" onClick={() => window.print()} className="btn-primary print:hidden">
    {label}
  </button>
);

export default PrintButton;
