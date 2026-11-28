import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import Modal from "./Modal.jsx";

function setup() {
  const onClose = vi.fn();
  render(
    <Modal open onClose={onClose} label="Test dialog">
      <input aria-label="Title" />
    </Modal>,
  );
  return { onClose };
}

describe("Modal", () => {
  it("does not close when pressing inside the dialog", () => {
    const { onClose } = setup();
    fireEvent.mouseDown(screen.getByLabelText("Title"));
    fireEvent.mouseDown(screen.getByRole("dialog"));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes when pressing the backdrop", () => {
    const { onClose } = setup();
    fireEvent.mouseDown(screen.getByTestId("modal-overlay"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape and via the close button", () => {
    const { onClose } = setup();
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByLabelText("Close"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("renders nothing when closed", () => {
    render(
      <Modal open={false} onClose={() => {}}>
        <p>hidden</p>
      </Modal>,
    );
    expect(screen.queryByText("hidden")).not.toBeInTheDocument();
  });
});
