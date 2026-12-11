import { SAMPLE_NOTICE } from "@/lib/sample-data";

export function SampleBanner() {
  return (
    <div className="border-b border-[#2a2a2a] bg-[#121212] px-4 py-2 text-center text-xs text-[#c8c8c8]">
      <span className="font-medium text-[#FF3038]">Phase 1 preview.</span>{" "}
      {SAMPLE_NOTICE}
    </div>
  );
}
