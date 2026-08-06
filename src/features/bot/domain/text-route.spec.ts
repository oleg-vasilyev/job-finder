import { describe, expect, it } from "vitest";
import { isCancelReason, routeFor, urlIn } from "#bot/domain/text-route.ts";


describe("routeFor()", () => {
  it("should read a bare link as an add", () => {
    expect(routeFor("https://boards.greenhouse.io/acme/jobs/4055")).toBe("add-url");
  });

  it("should read /add with a link as an add", () => {
    expect(routeFor("/add https://boards.greenhouse.io/acme/jobs/4055")).toBe("add-url");
  });

  it("should read add without the slash as an add too", () => {
    expect(routeFor("add https://acme.io/jobs/1")).toBe("add-url");
  });

  it("should accept an insecure link, since plenty of boards still serve one", () => {
    expect(routeFor("http://acme.io/jobs/1")).toBe("add-url");
  });

  it("should not read a link with words after it as a bare link", () => {
    expect(routeFor("https://acme.io/jobs/1 please")).toBe("none");
  });

  it("should read /add with a link and words after it as an add", () => {
    expect(routeFor("/add https://acme.io/jobs/1 please")).toBe("add-url");
  });

  it("should not read /add with no link as an add", () => {
    expect(routeFor("/add")).toBe("none");
  });

  it("should not read an add buried in a sentence as an add", () => {
    expect(routeFor("please add https://acme.io/1")).toBe("none");
  });

  it("should not read a link buried in a sentence as a bare link", () => {
    expect(routeFor("have a look at https://acme.io/1")).toBe("none");
  });

  it("should tolerate more than one space between add and the link", () => {
    expect(routeFor("/add   https://acme.io/1")).toBe("add-url");
  });

  it("should accept an insecure link after /add too", () => {
    expect(routeFor("/add http://acme.io/1")).toBe("add-url");
  });

  it("should read /review as a review", () => {
    expect(routeFor("/review")).toBe("review");
  });

  it("should read review without the slash as a review", () => {
    expect(routeFor("review")).toBe("review");
  });

  it("should read /help as help", () => {
    expect(routeFor("/help")).toBe("help");
  });

  it("should read help without the slash as help", () => {
    expect(routeFor("help")).toBe("help");
  });

  it("should answer /start with help, since that is the first thing Telegram sends", () => {
    expect(routeFor("/start")).toBe("help");
  });

  it("should ignore anything it does not recognise", () => {
    expect(routeFor("thanks")).toBe("none");
  });

  it("should ignore an empty message", () => {
    expect(routeFor("")).toBe("none");
  });

  it("should ignore a command it does not know", () => {
    expect(routeFor("/status")).toBe("none");
  });

  it("should not read review as part of a sentence", () => {
    expect(routeFor("review this please")).toBe("none");
  });

  it("should prefer the add route when a message is both a link and a word", () => {
    expect(routeFor("/add https://acme.io/review")).toBe("add-url");
  });
});

describe("urlIn()", () => {
  it("should pull the link out of an add command", () => {
    expect(urlIn("/add https://acme.io/jobs/1")).toBe("https://acme.io/jobs/1");
  });

  it("should hand back a bare link as it stands", () => {
    expect(urlIn("https://acme.io/jobs/1")).toBe("https://acme.io/jobs/1");
  });

  it("should stop the link at the first space", () => {
    expect(urlIn("/add https://acme.io/jobs/1 please")).toBe("https://acme.io/jobs/1");
  });

  it("should take the first link when a message carries two", () => {
    expect(urlIn("/add https://a.io/1 https://b.io/2")).toBe("https://a.io/1");
  });

  it("should find an insecure link too", () => {
    expect(urlIn("/add http://acme.io/jobs/1")).toBe("http://acme.io/jobs/1");
  });

  it("should find a link a phone keyboard capitalised, since the route accepts one", () => {
    expect(urlIn("HTTPS://acme.io/jobs/1")).toBe("HTTPS://acme.io/jobs/1");
  });

  it("should find nothing in a message with no link", () => {
    expect(urlIn("/review")).toBeNull();
  });
});

describe("isCancelReason()", () => {
  it("should treat a plain message as the reason", () => {
    expect(isCancelReason("salary too low")).toBe(true);
  });

  it("should not treat a command as the reason", () => {
    expect(isCancelReason("/review")).toBe(false);
  });

  it("should treat an empty message as a reason, since the user pressed send", () => {
    expect(isCancelReason("")).toBe(true);
  });

  it("should treat a message merely containing a slash as the reason", () => {
    expect(isCancelReason("pay/benefits")).toBe(true);
  });
});
