jest.mock("axios", () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

let axiosMock: { get: jest.Mock };

describe("commodity price feed", () => {
  const originalUrl = process.env.PRICE_FEED_API_URL;
  const originalKey = process.env.PRICE_FEED_API_KEY;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    axiosMock = jest.requireMock("axios").default as { get: jest.Mock };
    delete process.env.PRICE_FEED_API_URL;
    delete process.env.PRICE_FEED_API_KEY;
  });

  afterAll(() => {
    if (originalUrl === undefined) delete process.env.PRICE_FEED_API_URL;
    else process.env.PRICE_FEED_API_URL = originalUrl;
    if (originalKey === undefined) delete process.env.PRICE_FEED_API_KEY;
    else process.env.PRICE_FEED_API_KEY = originalKey;
  });

  it("returns an empty map without an endpoint and normalizes supported payloads", async () => {
    const service = await import("../priceFeedService");
    await expect(service.getCommodityPrices()).resolves.toEqual({});
    expect(axiosMock.get).not.toHaveBeenCalled();

    process.env.PRICE_FEED_API_URL = "https://prices.example.test/feed";
    process.env.PRICE_FEED_API_KEY = "feed-key";
    axiosMock.get.mockResolvedValueOnce({
      data: {
        prices: [
          { commodity: " Maize ", price: 100 },
          { name: "Rice", price: 200 },
          { commodity: "ignored", price: "300" },
          { price: 50 },
        ],
      },
    });
    await expect(service.getCommodityPrices()).resolves.toEqual({
      maize: 100,
      rice: 200,
    });
    expect(axiosMock.get).toHaveBeenCalledWith(
      "https://prices.example.test/feed",
      { headers: { Authorization: "Bearer feed-key" }, timeout: 5000 },
    );
  });

  it("caches successful data and falls back to the cache when refresh fails", async () => {
    process.env.PRICE_FEED_API_URL = "https://prices.example.test/feed";
    const clock = jest.spyOn(Date, "now").mockReturnValue(10_000);
    axiosMock.get
      .mockResolvedValueOnce({ data: [{ commodity: "maize", price: 100 }] })
      .mockRejectedValueOnce(new Error("feed unavailable"));
    const service = await import("../priceFeedService");

    await expect(service.getCommodityPrices()).resolves.toEqual({ maize: 100 });
    await expect(service.getCommodityPrices()).resolves.toEqual({ maize: 100 });
    expect(axiosMock.get).toHaveBeenCalledTimes(1);

    clock.mockReturnValue(10_000 + 60 * 60 * 1000 + 1);
    await expect(service.getCommodityPrices()).resolves.toEqual({ maize: 100 });
    expect(axiosMock.get).toHaveBeenCalledTimes(2);
    clock.mockRestore();
  });

  it("returns only positive market prices and warns when a quote deviates by more than 20%", async () => {
    process.env.PRICE_FEED_API_URL = "https://prices.example.test/feed";
    axiosMock.get.mockResolvedValue({
      data: [
        { commodity: "maize", price: 100 },
        { commodity: "free", price: 0 },
      ],
    });
    const service = await import("../priceFeedService");

    await expect(service.getMarketPrice(" MAIZE ")).resolves.toBe(100);
    await expect(service.getMarketPrice("free")).resolves.toBeNull();
    await expect(service.getMarketPrice("missing")).resolves.toBeNull();
    await expect(service.buildPriceWarning("maize", 120)).resolves.toBeNull();
    await expect(service.buildPriceWarning("maize", 121)).resolves.toContain("21.0% above");
    await expect(service.buildPriceWarning("maize", 79)).resolves.toContain("21.0% below");
    await expect(service.buildPriceWarning("maize", 0)).resolves.toBeNull();
    await expect(service.buildPriceWarning("missing", 500)).resolves.toBeNull();
  });
});
