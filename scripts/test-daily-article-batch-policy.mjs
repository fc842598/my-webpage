import assert from "node:assert/strict";
import {
  FIRST_RELEASE_MINUTE,
  LAST_RELEASE_MINUTE,
  assertProductionBatchSize,
  validateProductionSchedule,
} from "./daily-article-batch-policy.mjs";

function timeAt(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

function spreadSchedule(count) {
  const span = LAST_RELEASE_MINUTE - FIRST_RELEASE_MINUTE;
  return Array.from({ length: count }, (_, index) => timeAt(FIRST_RELEASE_MINUTE + Math.round(index * span / (count - 1))));
}

const schedule = validateProductionSchedule(spreadSchedule(5));
assert.equal(schedule.count, 5);
assert.ok(schedule.windows.every(count => count >= 1));
assert.ok(schedule.gaps.every((gap) => gap >= 10));

for (const count of [0, 4, 6, 10, 20, 30, 5.5]) {
  assert.throws(() => assertProductionBatchSize(count), /exactly 5 articles/);
}

assert.throws(
  () => validateProductionSchedule(["09:00", ...spreadSchedule(5).slice(1)]),
  /between 09:10 and 22:50/,
);
assert.throws(
  () => validateProductionSchedule(Array.from({ length: 5 }, (_, index) => timeAt(FIRST_RELEASE_MINUTE + index * 11))),
  /cover morning, afternoon, and evening/,
);

const recovery = validateProductionSchedule(
  ["16:40", "17:18", "18:34", "20:28", "22:22"],
  { recovery: true },
);
assert.equal(recovery.recovery, true);
assert.ok(recovery.gaps.every((gap) => gap >= 10));
assert.throws(
  () => validateProductionSchedule(
    ["19:10", "19:22", "19:34", "19:46", "20:00"],
    { recovery: true },
  ),
  /span at least 3 hours/,
);

console.log("Five-article daily plan checks passed.");
