const request = require("supertest");
const app = require("../../src/app");

describe("Health Check", () => {
  it("should return healthy status", async () => {
    const response = await request(app).get("/health").expect(200);

    expect(response.body.status).toBe("healthy");
    expect(response.body).toHaveProperty("timestamp");
    expect(response.body).toHaveProperty("uptime");
  });
});

describe("URL Shortening API", () => {
  describe("POST /api/shorten", () => {
    it("should create a short URL", async () => {
      const response = await request(app)
        .post("/api/shorten")
        .send({ url: "https://www.google.com" })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("shortCode");
      expect(response.body.data).toHaveProperty("shortUrl");
      expect(response.body.data.originalUrl).toBe("https://www.google.com");
    });

    it("should reject invalid URLs", async () => {
      const response = await request(app)
        .post("/api/shorten")
        .send({ url: "not-a-valid-url" })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body).toHaveProperty("error");
    });

    it("should reject missing URL", async () => {
      const response = await request(app)
        .post("/api/shorten")
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should accept custom alias", async () => {
      const customAlias = "mytest" + Date.now();
      const response = await request(app)
        .post("/api/shorten")
        .send({
          url: "https://www.example.com",
          customAlias,
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.shortCode).toBe(customAlias.toLowerCase());
    });
  });

  describe("GET /api/urls/:shortCode", () => {
    let testShortCode;

    beforeAll(async () => {
      const response = await request(app)
        .post("/api/shorten")
        .send({ url: "https://www.test-url-info.com" });
      testShortCode = response.body.data.shortCode;
    });

    it("should return URL info", async () => {
      const response = await request(app)
        .get(`/api/urls/${testShortCode}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.shortCode).toBe(testShortCode);
    });

    it("should return 404 for non-existent short code", async () => {
      const response = await request(app)
        .get("/api/urls/nonexistent123")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });
});

describe("Rate Limiting", () => {
  it("should include rate limit headers", async () => {
    const response = await request(app)
      .post("/api/shorten")
      .send({ url: "https://www.ratelimit-test.com" });

    expect(response.headers).toHaveProperty("x-ratelimit-limit");
    expect(response.headers).toHaveProperty("x-ratelimit-remaining");
  });
});
