import { loadLocale } from "@i18n/resources";
import i18n from "i18next";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { getStatusDisplayLabel } from "./domain";

describe("Chinese column labels", () => {
  beforeAll(async () => {
    await i18n.init({
      lng: "zh-CN",
      resources: { "zh-CN": { ...(await loadLocale("zh-CN")) } },
    });
  });

  it.each([
    ["to-do", "To Do", "待办"],
    ["in-progress", "In Progress", "进行中"],
    ["in-review", "In Review", "审核中"],
    ["done", "Done", "已完成"],
  ])("localizes the default %s column only", (slug, name, label) => {
    expect(getStatusDisplayLabel(slug, name)).toBe(label);
    expect(getStatusDisplayLabel(slug, "Custom")).toBe("Custom");
    expect(getStatusDisplayLabel("custom", name)).toBe(name);
  });
});
