import User from '../models/User.js';
import Submission from '../models/Submission.js';
import Contribution from '../models/Contribution.js';

export { badgeFor, contestPoints } from './scoring.js';
import { contestPoints } from './scoring.js';

export async function recalculateLeaderboard() {
  const contestTotals = await Submission.aggregate([
    { $lookup: { from: 'contests', localField: 'contest', foreignField: '_id', as: 'contestDoc' } },
    { $unwind: '$contestDoc' },
    { $match: { 'contestDoc.resultsStatus': 'published' } },
    { $group: { _id: '$participant', contestPoints: { $sum: '$leaderboardPoints' }, contestCount: { $sum: 1 }, solved: { $sum: { $size: { $filter: { input: '$answers', as: 'a', cond: { $gt: ['$$a.marksAwarded', 0] } } } } } } },
  ]);
  const contributionTotals = await Contribution.aggregate([
    { $match: { status: 'published' } },
    { $group: { _id: '$contributor', points: { $sum: '$pointsAwarded' } } },
  ]);
  const contestsByUser = new Map(contestTotals.map((row) => [row._id.toString(), row]));
  const contributionsByUser = new Map(contributionTotals.map((row) => [row._id.toString(), row.points]));
  const users = await User.find({}, '_id').lean();
  const bulk = users.map((user) => {
    const contest = contestsByUser.get(user._id.toString());
    const contributionPoints = contributionsByUser.get(user._id.toString()) || 0;
    return {
      updateOne: {
        filter: { _id: user._id },
        update: { $set: {
          points: (contest?.contestPoints || 0) + contributionPoints,
          contributionPoints,
          solvedProblems: contest?.solved || 0,
          contestsParticipated: contest?.contestCount || 0,
        } },
      },
    };
  });
  if (bulk.length) await User.bulkWrite(bulk);
}
