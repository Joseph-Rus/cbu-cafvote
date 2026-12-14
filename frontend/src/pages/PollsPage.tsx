import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useApp } from '../context/AppContext';
import type { Poll } from '../types';

interface PollsResponse {
  openPolls: Poll[];
  closedPolls: Poll[];
}

interface VoteResponse {
  poll?: Poll;
}

function PollResults({ poll }: { poll: Poll }) {
  const topVotes = poll.options.length > 0 ? Math.max(...poll.options.map((opt) => opt.votes)) : 0;

  return (
    <ul className="results">
      {poll.options.map((option) => {
        const isUserChoice = option.id === poll.user_option_id;
        const isWinner = !poll.is_open && topVotes > 0 && option.votes === topVotes;
        return (
          <li key={option.id}>
            <div className="result-label">
              <span>
                {isUserChoice ? <strong>{option.label}</strong> : option.label}
                {isUserChoice && (
                  <>
                    {' '}
                    <i className="bi bi-check-circle-fill" aria-hidden="true" />
                    <span className="sr-only">(your vote)</span>
                  </>
                )}
                {isWinner && (
                  <>
                    {' '}
                    <i className="bi bi-trophy-fill" aria-hidden="true" />
                    <span className="sr-only">(winner)</span>
                  </>
                )}
              </span>
              <span className="muted">
                {option.pct}% ({option.votes})
              </span>
            </div>
            <progress max={100} value={option.pct} aria-hidden="true" />
          </li>
        );
      })}
    </ul>
  );
}

export default function PollsPage() {
  const { user, toast } = useApp();
  const navigate = useNavigate();

  const [openPolls, setOpenPolls] = useState<Poll[]>([]);
  const [closedPolls, setClosedPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<number, number>>({});
  const [votingPollId, setVotingPollId] = useState<number | null>(null);
  const [pollErrors, setPollErrors] = useState<Record<number, string>>({});

  useEffect(() => {
    document.title = 'Dish battles - CafVote';
  }, []);

  const loadPolls = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<PollsResponse>('/api/polls');
      setOpenPolls(data.openPolls);
      setClosedPolls(data.closedPolls);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load polls.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPolls();
  }, [loadPolls]);

  async function handleVote(e: FormEvent, pollId: number) {
    e.preventDefault();
    const optionId = selectedOptions[pollId];
    if (!optionId) {
      setPollErrors((prev) => ({ ...prev, [pollId]: 'Pick one of the options first.' }));
      return;
    }

    setVotingPollId(pollId);
    setPollErrors((prev) => {
      const next = { ...prev };
      delete next[pollId];
      return next;
    });

    try {
      const res = await api<VoteResponse>(`/api/polls/${pollId}/vote`, {
        method: 'POST',
        body: { option_id: optionId }
      });
      if (res.poll) {
        const updated = res.poll;
        setOpenPolls((prev) => prev.map((p) => (p.id === pollId ? updated : p)));
      } else {
        await loadPolls();
      }
      toast('Vote recorded!', 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate('/login?next=/polls');
        return;
      }
      setPollErrors((prev) => ({
        ...prev,
        [pollId]: err instanceof ApiError ? err.message : 'Could not record your vote.'
      }));
    } finally {
      setVotingPollId(null);
    }
  }

  return (
    <div>
      <h1>Dish battles</h1>
      <p className="muted">One vote per poll. Sign in to cast your vote and see live results.</p>

      {error && (
        <div className="flash flash-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadPolls()}>
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div className="loading-box" role="status" aria-busy="true">
          <span className="spinner" aria-hidden="true" /> Loading polls...
        </div>
      ) : (
        <>
          <h2>Open</h2>
          {openPolls.length === 0 ? (
            <p className="muted">
              No open polls right now. You can <Link to="/suggestions">suggest a dish</Link> in the meantime.
            </p>
          ) : (
            <div className="cards">
              {openPolls.map((poll) => {
                const isVoting = votingPollId === poll.id;
                const pollError = pollErrors[poll.id];
                return (
                  <article key={poll.id} className="card">
                    <h3>{poll.title}</h3>
                    <p className="muted">
                      {poll.location_short_name || 'All campus'} · {poll.total_votes}{' '}
                      {poll.total_votes === 1 ? 'vote' : 'votes'}
                    </p>
                    {poll.description && <p>{poll.description}</p>}

                    {user && !poll.user_option_id ? (
                      <form
                        className="form"
                        aria-busy={isVoting}
                        onSubmit={(e) => void handleVote(e, poll.id)}
                      >
                        <fieldset>
                          <legend className="sr-only">{poll.title}</legend>
                          {poll.options.map((option) => (
                            <label key={option.id} className="check">
                              <input
                                type="radio"
                                name={`poll-${poll.id}`}
                                value={option.id}
                                checked={selectedOptions[poll.id] === option.id}
                                onChange={() =>
                                  setSelectedOptions((prev) => ({ ...prev, [poll.id]: option.id }))
                                }
                                required
                              />
                              {option.label}
                            </label>
                          ))}
                        </fieldset>
                        {pollError && (
                          <p className="error" role="alert">
                            {pollError}
                          </p>
                        )}
                        <button type="submit" className="btn" disabled={isVoting}>
                          {isVoting && <span className="spinner" aria-hidden="true" />}
                          Vote
                        </button>
                      </form>
                    ) : (
                      <>
                        <PollResults poll={poll} />
                        {!user && (
                          <p>
                            <Link to="/login?next=/polls">Sign in</Link> to vote.
                          </p>
                        )}
                      </>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <h2>Past battles</h2>
          {closedPolls.length === 0 ? (
            <p className="muted">No finished polls yet.</p>
          ) : (
            <div className="cards">
              {closedPolls.map((poll) => (
                <article key={poll.id} className="card">
                  <h3>{poll.title}</h3>
                  <p className="muted">
                    {poll.location_short_name || 'All campus'} · Closed · {poll.total_votes}{' '}
                    {poll.total_votes === 1 ? 'vote' : 'votes'}
                  </p>
                  {poll.description && <p>{poll.description}</p>}
                  <PollResults poll={poll} />
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
