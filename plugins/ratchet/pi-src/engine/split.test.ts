import { describe, expect, test } from "bun:test"
import { makeSplit, splitSizes } from "./split.ts"

const ids = Array.from({ length: 20 }, (_, i) => `c${String(i + 1).padStart(2, "0")}`)
const strata = Object.fromEntries(ids.map((id, i) => [id, `cat${i % 4}`]))

describe("makeSplit", () => {
  test("train and test partition the cases: no overlap, none lost", () => {
    const { train, test } = makeSplit(ids, strata, 0.4)
    expect(train.filter((id) => test.includes(id))).toEqual([])
    expect([...train, ...test].sort()).toEqual(ids)
    expect(test.length).toBe(8)
  })

  test("the split does not depend on the order of the list", () => {
    expect(makeSplit([...ids].reverse(), strata, 0.4)).toEqual(makeSplit(ids, strata, 0.4))
  })

  test("every stratum has a test case when the fraction allows it", () => {
    const { test } = makeSplit(ids, strata, 0.4)
    for (const label of new Set(Object.values(strata))) expect(test.some((id) => strata[id] === label)).toBe(true)
  })

  test("splitSizes matches the split it describes", () => {
    const { train, test } = makeSplit(ids, {}, 0.3)
    expect(splitSizes(20, 0.3)).toEqual({ train: train.length, test: test.length })
  })
})
