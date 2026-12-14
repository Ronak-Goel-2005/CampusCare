"use client";

export function JourneyHint({
  happening,
  needToDo,
  next,
}: {
  happening: string;
  needToDo: string;
  next: string;
}) {
  const items = [
    { label: "What is happening", text: happening },
    { label: "What you need to do", text: needToDo },
    { label: "What happens next", text: next },
  ];
  return (
    <ol className="grid gap-3 sm:grid-cols-3">
      {items.map((item, index) => (
        <li
          key={item.label}
          className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-soft"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
            {index + 1}. {item.label}
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{item.text}</p>
        </li>
      ))}
    </ol>
  );
}
