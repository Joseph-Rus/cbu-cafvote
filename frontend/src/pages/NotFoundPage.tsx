import { useEffect } from 'react';
import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  useEffect(() => {
    document.title = 'Not found - CafVote';
  }, []);

  return (
    <div className="narrow">
      <h1>404 Not Found</h1>
      <p>That page doesn&apos;t exist.</p>
      <p>
        <Link to="/" className="btn">
          Back to the menu
        </Link>
      </p>
    </div>
  );
}
