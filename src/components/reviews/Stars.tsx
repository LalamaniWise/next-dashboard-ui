// Star rating shown on the website and dashboard (read only)
const Stars = ({ value, size = "text-base" }: { value: number; size?: string }) => (
  <span className={`${size} tracking-tight`} aria-label={`${value.toFixed(1)} out of 5 stars`} role="img">
    {[1, 2, 3, 4, 5].map((i) => (
      <span key={i} aria-hidden className={value >= i - 0.25 ? "text-amber-400" : "text-gray-300"}>
        ★
      </span>
    ))}
  </span>
);

export default Stars;
