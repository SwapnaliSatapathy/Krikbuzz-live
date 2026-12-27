import { getBadgeVariant } from "../utils/deliveryDisplay";

const SIZE_CLASS = {
  sm: "kb-badge--sm",
  md: "kb-badge--md",
  lg: "kb-badge--lg",
  xl: "kb-badge--xl",
  feed: "kb-badge--feed",
  tracker: "kb-badge--tracker",
};

const VARIANT_CLASS = {
  neutral: "kb-badge--neutral",
  four: "kb-badge--four",
  six: "kb-badge--six",
  wicket: "kb-badge--wicket",
  extra: "kb-badge--extra",
};

/**
 * Circular delivery bead (squares for wickets, dashed gold rings for extras).
 * Reused in the scorer band tracker, feed rows, latest-delivery card, catch-up
 * strip, hero preview and auth artwork.
 */
export default function OutcomeBadge({
  outcome,
  size = "md",
  variant,
  className = "",
  children,
  ...rest
}) {
  const resolvedVariant = variant || getBadgeVariant(outcome);
  const sizeClass = SIZE_CLASS[size] || SIZE_CLASS.md;
  const variantClass = VARIANT_CLASS[resolvedVariant] || VARIANT_CLASS.neutral;
  const squareClass =
    resolvedVariant === "wicket" ? "kb-badge--square" : "";

  return (
    <span
      className={`kb-badge ${sizeClass} ${variantClass} ${squareClass} ${className}`.trim()}
      {...rest}
    >
      {children ?? outcome?.shortLabel ?? "0"}
    </span>
  );
}
