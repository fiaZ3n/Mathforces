import Contest from '../models/Contest.js';
import Contribution from '../models/Contribution.js';
import Question from '../models/Question.js';
import Notification from '../models/Notification.js';
import { recalculateLeaderboard } from './leaderboard.js';

export async function closeExpiredContests() {
  const now = new Date();
  await Contest.updateMany({ status: 'scheduled', startAt: { $lte: now } }, { $set: { status: 'live' } });
  const expired = await Contest.find({ status: { $in: ['scheduled', 'live'] } });
  for (const contest of expired) {
    const endsAt = new Date(new Date(contest.startAt).getTime() + contest.durationMinutes * 60_000);
    if (endsAt <= now) {
      contest.status = 'ended';
      if (contest.resultsStatus === 'not_started') contest.resultsStatus = 'in_review';
      await contest.save();
    }
  }
}

async function publishContribution(contribution) {
  if (contribution.status !== 'pending') return false;
  contribution.status = 'published';
  contribution.publishedAt = new Date();
  contribution.pointsAwarded = contribution.type === 'question' || contribution.type === 'mcq' ? 20 : 10;
  if (['question', 'mcq'].includes(contribution.type) && !contribution.questionRef) {
    const question = await Question.create({
      title: contribution.title,
      statement: contribution.questionStatement || contribution.description,
      type: contribution.type === 'mcq' ? 'mcq' : 'written',
      options: contribution.options,
      correctOption: contribution.correctOption,
      topic: contribution.topic,
      difficulty: contribution.difficulty,
      points: 10,
      source: 'Community',
      createdBy: contribution.contributor,
      attachments: contribution.files,
    });
    contribution.questionRef = question._id;
  }
  await contribution.save();
  return true;
}

export async function autoPublishContributions() {
  const due = await Contribution.find({ status: 'pending', autoPublishAt: { $lte: new Date() } }).limit(100);
  let changed = false;
  for (const contribution of due) {
    const published = await publishContribution(contribution);
    changed = published || changed;
    if (published) await Notification.create({ recipient: contribution.contributor, title: 'Contribution published', message: `“${contribution.title}” was published automatically after the review window.`, type: 'contribution', href: '/contributions' });
  }
  if (changed) await recalculateLeaderboard();
}

export function startLifecycleJobs() {
  const run = async () => {
    try {
      await closeExpiredContests();
      await autoPublishContributions();
    } catch (error) {
      console.error('Lifecycle job failed:', error.message);
    }
  };
  run();
  return setInterval(run, 60_000);
}

export { publishContribution };
