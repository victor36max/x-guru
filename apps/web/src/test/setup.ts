import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

Reflect.set(globalThis, "__UI_SDK_STRICT__", true);

HTMLElement.prototype.showPopover = function showPopoverStub() {
  this.dataset["popoverOpen"] = "true";
};

HTMLElement.prototype.hidePopover = function hidePopoverStub() {
  delete this.dataset["popoverOpen"];
};

function* emptyIterator() {
  // Empty DOMRectList stub
}

Element.prototype.getAnimations = () => [];
Element.prototype.scrollIntoView = function scrollIntoViewStub() {
  // No-op in happy-dom
};
Element.prototype.checkVisibility = () => true;
Reflect.set(Element.prototype, "getClientRects", () => ({
  length: 0,
  item: () => null,
  [Symbol.iterator]: emptyIterator,
}));

document.elementFromPoint = () => null;
document.elementsFromPoint = () => [];

class ResizeObserverStub {
  observe() {
    // No-op
  }
  unobserve() {
    // No-op
  }
  disconnect() {
    // No-op
  }
}

globalThis.ResizeObserver ??= ResizeObserverStub;

const popoverStyle = document.createElement("style");
popoverStyle.textContent = "[popover] { display: block !important }";
document.head.append(popoverStyle);

afterEach(() => {
  cleanup();
});
