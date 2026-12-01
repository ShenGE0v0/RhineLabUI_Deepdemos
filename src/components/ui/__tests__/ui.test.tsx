import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button, GhostButton, Input } from "@/components/ui";

describe("UI primitives", () => {
  it("renders Ring UI Button and triggers onClick", () => {
    const onClick = vi.fn();
    render(
      <Button primary onClick={onClick}>
        点击进入
      </Button>,
    );
    const btn = screen.getByRole("button", { name: "点击进入" });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders Ring UI Input with fullWidth and fires onChange", () => {
    const onChange = vi.fn();
    render(
      <Input
        fullWidth
        borderless
        aria-label="检索档案"
        placeholder="输入作品"
        onChange={onChange}
      />,
    );
    const input = screen.getByRole("textbox", { name: "检索档案" });
    fireEvent.change(input, { target: { value: "X-001" } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("renders GhostButton with disabled state", () => {
    const onClick = vi.fn();
    render(
      <GhostButton disabled onClick={onClick}>
        检索
      </GhostButton>,
    );
    const btn = screen.getByRole("button", { name: "检索" });
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });
});
