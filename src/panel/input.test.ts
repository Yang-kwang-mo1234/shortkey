import { expect, test, vi } from "vitest";
import { connectKeyboard } from "./input";

const nextFrame = () => Promise.resolve();

test("입력 칸이 준비될 때까지 다시 연결함", async () => {
  const activate = vi
    .fn<() => Promise<boolean>>()
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(false)
    .mockResolvedValue(true);
  expect(await connectKeyboard(activate, nextFrame)).toBe(true);
  expect(activate).toHaveBeenCalledTimes(3);
});

test("화면이 그려진 뒤에 연결함", async () => {
  const order: string[] = [];
  await connectKeyboard(
    async () => order.push("activate") > 0,
    async () => void order.push("frame"),
  );
  expect(order).toEqual(["frame", "activate"]);
});

test("끝내 연결하지 못하면 그만둠", async () => {
  const activate = vi.fn(async () => false);
  expect(await connectKeyboard(activate, nextFrame)).toBe(false);
  expect(activate).toHaveBeenCalledTimes(10);
});
