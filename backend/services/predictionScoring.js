
import Ball from "../models/Ball.js";
import Prediction from "../models/Prediction.js";

export const scorePredictionsForOver = async (
  matchId,
  innings,
  over,
  cycle = 1
) => {
  // 1. Get every delivery from this over in this cycle
  const balls = await Ball.find({
    matchId,
    cycle,
    innings,
    over,
  });

  // 2. Calculate the total runs scored in this over
  const totalRuns = balls.reduce((total, ball) => total + ball.runs, 0);

  // 3. Convert actual runs into a bucket
  let actualBucket;

  if (totalRuns <= 5) {
    actualBucket = "0-5";
  } else if (totalRuns <= 10) {
    actualBucket = "6-10";
  } else {
    actualBucket = "11+";
  }

  // 4. Find predictions that haven't been scored yet in this cycle
  const predictions = await Prediction.find({
    matchId,
    cycle,
    innings,
    over,
    isScored: false,
  });

  const buckets = ["0-5", "6-10", "11+"];

  // 5. Calculate and save points for each prediction
  for (const prediction of predictions) {
    let points = 0;

    if (prediction.predictedBucket === actualBucket) {
      points = 10;
    } else {
      const predictedIndex = buckets.indexOf(prediction.predictedBucket);
      const actualIndex = buckets.indexOf(actualBucket);

      if (Math.abs(predictedIndex - actualIndex) === 1) {
        points = 3;
      }
    }

    // Update only if it hasn't already been scored
    await Prediction.updateOne(
      { _id: prediction._id, isScored: false },
      { $set: { points, isScored: true } }
    );
  }

  return { totalRuns, actualBucket, scoredCount: predictions.length };
};
