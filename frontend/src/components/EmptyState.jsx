import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export default function EmptyState({ icon: Icon, title, description, actionLabel, actionTo, testId = "empty-state" }) {
  return (
    <div
      data-testid={testId}
      className="bg-vintago-surface border border-vintago-border/60 rounded-3xl p-6 sm:p-10 text-center flex flex-col items-center max-w-2xl mx-auto"
    >
      {Icon && (
        <div className="w-16 h-16 rounded-2xl bg-vintago-surface-container flex items-center justify-center text-vintago-ink-soft mb-6">
          <Icon size={28} />
        </div>
      )}
      <h3
        className="text-2xl sm:text-3xl font-medium tracking-tight text-vintago-ink mb-3"
        style={{ fontFamily: "Outfit, sans-serif" }}
      >
        {title}
      </h3>
      <p className="text-vintago-ink-soft text-base leading-relaxed max-w-md mb-6">{description}</p>
      {actionLabel && actionTo && (
        <Button asChild className="min-h-[48px] rounded-full bg-vintago-terracotta hover:bg-vintago-terracotta-light text-white px-6 py-3">
          <Link to={actionTo} data-testid={`${testId}-action`}>{actionLabel}</Link>
        </Button>
      )}
    </div>
  );
}
