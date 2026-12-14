interface StarsProps {
  rating: number;
}

export function Stars({ rating }: StarsProps) {
  const clamped = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className="stars" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i
          key={i}
          className={`bi bi-star${i <= clamped ? '-fill' : ''}`}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}
