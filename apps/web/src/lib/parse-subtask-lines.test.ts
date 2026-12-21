import { expect, it } from "vite-plus/test";
import { parseSubtaskLines } from "./parse-subtask-lines";
it("strips checklist and numbered prefixes, preserving order and duplicates", () => {
  expect(
    parseSubtaskLines(
      " - [ ] 一\r\n* [x] 二\n• [X] 三\n1. four\n12) five\n3、六\n\n six - seven \nsix - seven",
    ),
  ).toEqual([
    "一",
    "二",
    "三",
    "four",
    "five",
    "六",
    "six - seven",
    "six - seven",
  ]);
});
it("drops empty items", () =>
  expect(parseSubtaskLines(" * [ ] \n 2. \n • \r\n")).toEqual([]));
