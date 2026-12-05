import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  TRADE_LIFECYCLE_KEYS,
  findMissingTemplateKeys,
  getTemplate,
  renderTemplate,
  resolveLocale,
} from "../notificationTemplate.service";

describe("notification template catalog", () => {
  it("contains a title and body for every lifecycle key in every locale", () => {
    expect(findMissingTemplateKeys()).toEqual([]);
    expect(SUPPORTED_LOCALES).toContain(DEFAULT_LOCALE);
    expect(TRADE_LIFECYCLE_KEYS).toContain("trade.completed");
  });

  it.each([
    ["en-GB", "en"],
    ["yo_NG", "yo"],
    ["PCM", "pcm"],
    ["", DEFAULT_LOCALE],
    ["unsupported", DEFAULT_LOCALE],
  ])("resolves %s to %s", (input, expected) => {
    expect(resolveLocale(input)).toBe(expected);
  });

  it("interpolates supplied values and leaves unknown placeholders intact", () => {
    expect(
      renderTemplate("trade.created", "en", { tradeId: 42 }).body,
    ).toContain("trade 42");
    expect(getTemplate("trade.created", "unsupported").title).toBe(
      getTemplate("trade.created", "en").title,
    );
    expect(renderTemplate("trade.created", "en").body).toContain("{{tradeId}}");
  });
});
