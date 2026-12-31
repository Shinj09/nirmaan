/**
 * The top of every dashboard page: its name, one line about it, and what can be done there.
 * @param {{ title: any, text?: any, badge?: any, children?: any, className?: string }} props children are the buttons
 */
export default function PageHeader({ title, text, badge, children, className = "" }) {
  return (
    <header className={"flex flex-wrap items-end justify-between gap-x-6 gap-y-4 " + className}>
      <div className="min-w-0 max-w-2xl flex-1 basis-72">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-balance text-[1.75rem] font-bold leading-tight tracking-tight sm:text-3xl">{title}</h1>
          {badge}
        </div>
        {text && <p className="mt-1.5 text-pretty text-sm leading-relaxed text-slate-600">{text}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
