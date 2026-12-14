const { db } = require('../db');

function pollResults(pollId) {
  const rows = db.prepare(`
    SELECT o.id, o.label, COUNT(v.id) AS votes
    FROM poll_options o
    LEFT JOIN poll_votes v ON v.option_id = o.id
    WHERE o.poll_id = ?
    GROUP BY o.id
    ORDER BY o.id
  `).all(pollId);

  const totalVotes = rows.reduce((sum, row) => sum + row.votes, 0);
  const options = rows.map((row) => ({
    ...row,
    pct: totalVotes > 0 ? Math.round((row.votes / totalVotes) * 100) : 0
  }));
  return { options, total_votes: totalVotes };
}

function listPolls(userId) {
  const polls = db.prepare(`
    SELECT p.*, l.short_name AS location_short_name
    FROM polls p
    LEFT JOIN locations l ON l.id = p.location_id
    ORDER BY p.is_open DESC, p.created_at DESC, p.id DESC
  `).all();
  const myVote = db.prepare('SELECT option_id FROM poll_votes WHERE poll_id = ? AND user_id = ?');

  return polls.map((poll) => ({
    ...poll,
    ...pollResults(poll.id),
    is_open: Boolean(poll.is_open),
    user_option_id: myVote.get(poll.id, userId)?.option_id ?? null
  }));
}

module.exports = { listPolls };
