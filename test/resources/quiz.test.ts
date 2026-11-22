import { describe, expect, it, vi } from "vitest";
import { QuizResource } from "../../src/resources/quiz.js";
import type { QuizData } from "../../src/types/quiz.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { TEST_BASE_URL, createTestHttp } from "../helpers/client.js";
import { createMockFetch } from "../helpers/mock-fetch.js";
import type { ScriptedResponse } from "../helpers/mock-fetch.js";

const TOKEN = makeAccessToken(60 * 60 * 1000);

function setup(responses: ScriptedResponse[]) {
  const mock = createMockFetch(responses);
  const { http } = createTestHttp({ mock, accessToken: TOKEN });
  return { mock, quiz: new QuizResource(http) };
}

function url(path: string): string {
  return `${TEST_BASE_URL}${path}`;
}

function json(value: unknown): string {
  return JSON.stringify(value);
}

function futureIso(ms: number): string {
  return new Date(Date.now() + ms).toISOString();
}

function quizData(overrides: Partial<QuizData> = {}): QuizData {
  return {
    id: 7,
    type: "Unselected",
    question: {
      type: "MOST_PLAYED",
      countType: "TOTAL",
      gender: "MALE",
      period: "DAILY",
      plots: [
        { id: "p1", name: "One", interactionCount: 10 },
        { id: "p2", name: "Two", interactionCount: 50 },
      ],
    },
    ...overrides,
  };
}

describe("QuizResource", () => {
  it("gets the daily quiz", async () => {
    const body = quizData();
    const { mock, quiz } = setup([{ body: json(body) }]);

    const result = await quiz.get();

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(url("/v1/daily-quizzes"));
    expect(mock.calls[0]!.body).toBeNull();
  });

  it("joins with a bare plot id", async () => {
    const body = {
      success: true,
      selection: { type: "SinglePlotSelection", plotId: "p2" },
    };
    const { mock, quiz } = setup([{ body: json(body) }]);

    const result = await quiz.join(7, "p2");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(url("/v1/daily-quizzes/7/selection"));
    expect(mock.json(0)).toEqual({
      selection: { type: "SinglePlotSelection", plotId: "p2" },
    });
  });

  it("joins with an explicit selection object", async () => {
    const { mock, quiz } = setup([{ body: "{}" }]);

    await quiz.join("7", { plotId: "p2" });

    expect(mock.calls[0]!.url).toBe(url("/v1/daily-quizzes/7/selection"));
    expect(mock.json(0)).toEqual({
      selection: { type: "SinglePlotSelection", plotId: "p2" },
    });
  });

  it("claims the reward with no body", async () => {
    const body = {
      success: true,
      reward: { type: "coin", amount: 100, currency: "COIN" },
    };
    const { mock, quiz } = setup([{ body: json(body) }]);

    const result = await quiz.claim(7);

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(url("/v1/daily-quizzes/7/claim-reward"));
    expect(mock.calls[0]!.body).toBeNull();
    expect(mock.calls[0]!.headers["Content-Type"]).toBe("application/json");
  });

  it("autoParticipate joins the best plot, re-fetches and claims", async () => {
    const wait = vi.fn(async () => {});
    const joined = quizData({
      type: "Selected",
      selection: { type: "SinglePlotSelection", plotId: "p2" },
      availableAt: futureIso(-1000),
      rewardUntil: futureIso(60 * 60 * 1000),
    });
    const claim = {
      success: true,
      reward: { type: "coin", amount: 100, currency: "COIN" },
    };
    const { mock, quiz } = setup([
      { body: json(quizData()) },
      { body: json({ id: "p1", name: "One", interactionCount: 10 }) },
      { body: json({ id: "p2", name: "Two", interactionCount: 50 }) },
      { body: json({ success: true }) },
      { body: json(joined) },
      { body: json(claim) },
    ]);

    const result = await quiz.autoParticipate({ wait });

    expect(result.outcome).toBe("claimed");
    expect(result.quizId).toBe(7);
    expect(result.justJoined).toBe(true);
    expect(result.joined).toBe(true);
    expect(result.selectedPlot).toEqual({
      id: "p2",
      name: "Two",
      interactionCount: 50,
    });
    expect(result.selection).toEqual({
      type: "SinglePlotSelection",
      plotId: "p2",
    });
    expect(result.claim).toEqual(claim);
    expect(result.error).toBeNull();
    expect(result.message).toContain("報酬を受け取りました");
    expect(wait.mock.calls).toEqual([[500]]);

    expect(mock.calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `GET ${url("/v1/daily-quizzes")}`,
      `GET ${url("/v1/plots/p1")}`,
      `GET ${url("/v1/plots/p2")}`,
      `POST ${url("/v1/daily-quizzes/7/selection")}`,
      `GET ${url("/v1/daily-quizzes")}`,
      `POST ${url("/v1/daily-quizzes/7/claim-reward")}`,
    ]);
    expect(mock.json(3)).toEqual({
      selection: { type: "SinglePlotSelection", plotId: "p2" },
    });
  });

  it("autoParticipate stops when there is no quiz", async () => {
    const { mock, quiz } = setup([{ body: "{}" }]);

    const result = await quiz.autoParticipate();

    expect(result).toMatchObject({
      outcome: "no-quiz",
      quizId: null,
      message: "クイズが見つかりません",
    });
    expect(mock.calls).toHaveLength(1);
  });

  it("autoParticipate stops when the reward was already claimed", async () => {
    const { quiz } = setup([
      {
        body: json(
          quizData({
            type: "Claimed",
            selection: { type: "SinglePlotSelection", plotId: "p2" },
          }),
        ),
      },
    ]);

    const result = await quiz.autoParticipate();

    expect(result.outcome).toBe("already-claimed");
    expect(result.joined).toBe(true);
    expect(result.message).toBe("報酬は既に受取済みです");
  });

  it("autoParticipate stops when the quiz has no options", async () => {
    const data = quizData({
      question: {
        type: "MOST_PLAYED",
        countType: "TOTAL",
        gender: "MALE",
        period: "DAILY",
        plots: [],
      },
    });
    const { mock, quiz } = setup([{ body: json(data) }]);

    const result = await quiz.autoParticipate();

    expect(result.outcome).toBe("no-options");
    expect(result.message).toBe("クイズに選択肢がありません");
    expect(mock.calls).toHaveLength(1);
  });

  it("autoParticipate falls back to the first plot without interaction counts", async () => {
    const wait = vi.fn(async () => {});
    const joined = quizData({
      type: "Selected",
      availableAt: futureIso(60 * 60 * 1000),
      rewardUntil: futureIso(2 * 60 * 60 * 1000),
    });
    const { mock, quiz } = setup([
      { body: json(quizData()) },
      { body: json({ id: "p1", name: "One" }) },
      { body: json({ id: "p2", name: "Two" }) },
      { body: json({ success: true }) },
      { body: json(joined) },
    ]);

    const result = await quiz.autoParticipate({ wait });

    expect(result.outcome).toBe("joined-waiting");
    expect(result.selectedPlot?.id).toBe("p1");
    expect(mock.json(3)).toEqual({
      selection: { type: "SinglePlotSelection", plotId: "p1" },
    });
  });

  it("autoParticipate reports a reward window that has not opened", async () => {
    const availableAt = futureIso(60 * 60 * 1000);
    const data = quizData({
      type: "Selected",
      selection: { type: "SinglePlotSelection", plotId: "p2" },
      availableAt,
      rewardUntil: futureIso(3 * 60 * 60 * 1000),
    });
    const { mock, quiz } = setup([{ body: json(data) }]);

    const result = await quiz.autoParticipate();

    expect(result.outcome).toBe("joined-waiting");
    expect(result.joined).toBe(true);
    expect(result.justJoined).toBe(false);
    expect(result.message).toContain("報酬開始:");
    expect(mock.calls).toHaveLength(1);
  });

  it("autoParticipate reports a closed reward window", async () => {
    const data = quizData({
      type: "Selected",
      selection: { type: "SinglePlotSelection", plotId: "p2" },
      rewardUntil: futureIso(-60 * 60 * 1000),
    });
    const { quiz } = setup([{ body: json(data) }]);

    const result = await quiz.autoParticipate();

    expect(result.outcome).toBe("reward-window-closed");
    expect(result.message).toContain("報酬期間終了");
  });

  it("autoParticipate retries the claim once after joining", async () => {
    const wait = vi.fn(async () => {});
    const joined = quizData({
      type: "Selected",
      availableAt: futureIso(-1000),
      rewardUntil: futureIso(60 * 60 * 1000),
    });
    const claim = { success: true, reward: { type: "coin", amount: 50 } };
    const { mock, quiz } = setup([
      { body: json(quizData()) },
      { body: json({ id: "p1", name: "One", interactionCount: 10 }) },
      { body: json({ id: "p2", name: "Two", interactionCount: 50 }) },
      { body: json({ success: true }) },
      { body: json(joined) },
      { status: 500, body: "claim failed" },
      { body: json(claim) },
    ]);

    const result = await quiz.autoParticipate({ wait });

    expect(result.outcome).toBe("claimed");
    expect(result.retriedClaim).toBe(true);
    expect(result.claim).toEqual(claim);
    expect(result.message).toContain("リトライ");
    expect(wait.mock.calls).toEqual([[500], [2000]]);
    expect(mock.calls[6]!.url).toBe(url("/v1/daily-quizzes/7/claim-reward"));
  });

  it("autoParticipate reports a claim failure after the retry", async () => {
    const wait = vi.fn(async () => {});
    const joined = quizData({
      type: "Selected",
      availableAt: futureIso(-1000),
      rewardUntil: futureIso(60 * 60 * 1000),
    });
    const { quiz } = setup([
      { body: json(quizData()) },
      { body: json({ id: "p1", name: "One", interactionCount: 10 }) },
      { body: json({ id: "p2", name: "Two", interactionCount: 50 }) },
      { body: json({ success: true }) },
      { body: json(joined) },
      { status: 500, body: "claim failed" },
      { status: 500, body: "claim failed again" },
    ]);

    const result = await quiz.autoParticipate({ wait });

    expect(result.outcome).toBe("claim-failed");
    expect(result.retriedClaim).toBe(true);
    expect(result.error).toBeInstanceOf(Error);
    expect(result.message).toContain("参加しました。報酬受け取り失敗");
  });

  it("autoParticipate does not retry a claim when it did not just join", async () => {
    const wait = vi.fn(async () => {});
    const data = quizData({
      type: "Selected",
      availableAt: futureIso(-1000),
      rewardUntil: futureIso(60 * 60 * 1000),
    });
    const { mock, quiz } = setup([
      { body: json(data) },
      { status: 500, body: "claim failed" },
    ]);

    const result = await quiz.autoParticipate({ wait });

    expect(result.outcome).toBe("claim-failed");
    expect(result.retriedClaim).toBe(false);
    expect(result.message).toContain("参加済み。報酬受け取り失敗");
    expect(wait).not.toHaveBeenCalled();
    expect(mock.calls).toHaveLength(2);
  });

  it("autoParticipate reports transport errors without throwing", async () => {
    const { quiz } = setup([{ status: 500, body: "boom" }]);

    const result = await quiz.autoParticipate();

    expect(result.outcome).toBe("error");
    expect(result.error).toBeInstanceOf(Error);
    expect(result.message).toMatch(/^エラー: /);
  });
});
