import json
import os
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("BASE_URL", "http://localhost:5173").rstrip("/")
ENVIRONMENT = "https://111111111111411181111111111111.11.environment.api.powerplatform.com"
AUTH_URL = "https://token.botframework.com/fixture-exchange"
INIT = """
window.Microsoft = { Dynamic365: { Portal: { orgEnvironmentId: '11111111-1111-4111-8111-111111111111' } } };
if (location.pathname.endsWith('/bot-chat.html')) {
  window.fixtureSession = Math.random();
  window.fixtureActions = [];
  let dispatch;
  const sdk = {
    createStore(initial, middleware) {
      dispatch = middleware({ dispatch: action => dispatch(action) })(action => window.fixtureActions.push(action));
      window.fixtureDispatch = action => dispatch(action);
      return { dispatch };
    },
    createDirectLine(options) {
      window.fixtureOptions = options;
      return { end: () => { window.fixtureEnded = true; } };
    },
    renderWebChat(options, container) {
      window.fixtureDirection = options.dir;
      const input = document.createElement('input');
      input.setAttribute('aria-label', 'Message Partner assistant');
      container.append(input);
      dispatch({ type: 'DIRECT_LINE/CONNECT_FULFILLED' });
    }
  };
  const append = Element.prototype.append;
  Element.prototype.append = function(...nodes) {
    for (const node of nodes) {
      if (node instanceof HTMLScriptElement && node.src.endsWith('/webchat-4.18.0.js')) {
        window.WebChat = sdk;
        queueMicrotask(() => node.dispatchEvent(new Event('load')));
      } else append.call(this, node);
    }
  };
}
"""


def endpoints(context, status=200):
    calls = []

    def agent(route):
        request = route.request
        calls.append({"url": request.url, "method": request.method, "body": request.post_data})
        if "regionalchannelsettings" in request.url:
            route.fulfill(json={"channelUrlsById": {"directline": "https://europe.directline.botframework.com/"}})
        else:
            route.fulfill(status=status, json={"token": "fixture-token", "conversationId": "fixture-conversation"})

    context.route(ENVIRONMENT + "/**", agent)
    context.route("**/_layout/tokenhtml", lambda route: route.fulfill(
        content_type="text/html", body='<input name="__RequestVerificationToken" value="fixture-csrf">'
    ))

    def portal_token(route):
        calls.append({"url": route.request.url, "csrf": route.request.headers.get("__requestverificationtoken")})
        route.fulfill(content_type="application/jwt", body="header.payload.signature")

    def exchange(route):
        calls.append({"url": route.request.url, "body": route.request.post_data})
        route.fulfill(status=200, body="")

    context.route("**/_services/auth/portalusertoken", portal_token)
    context.route(AUTH_URL, exchange)
    return calls


def frame_for(page):
    frame = page.frame(url=lambda url: url.endswith("/bot-chat.html"))
    assert frame is not None, "Chat iframe did not load"
    return frame


def wait_sent(frame, question):
    frame.wait_for_function(
        "question => window.fixtureActions.some(action => action.type === 'WEB_CHAT/SEND_MESSAGE' && action.payload.text === question)",
        arg=question,
    )


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            for width, direction in [(1440, "ltr"), (390, "ltr"), (1440, "rtl"), (390, "rtl")]:
                context = browser.new_context(viewport={"width": width, "height": 900})
                context.add_init_script(INIT)
                calls = endpoints(context)
                page = context.new_page()
                page.goto(BASE)
                page.wait_for_load_state("networkidle")
                page.evaluate("direction => { document.documentElement.dir = direction; }", direction)
                assert page.locator("[data-assistant-fab]").count() == 0
                if width < 768:
                    page.get_by_role("button", name="Search", exact=True).click()
                page.get_by_role("button", name="Ask Partner assistant", exact=True).click()
                chat = page.get_by_role("dialog", name="Partner assistant", exact=True)
                expect(chat).to_be_visible()
                page.frame_locator('iframe[src="/bot-chat.html"]').get_by_role("textbox").wait_for()
                page.get_by_role("button", name="Restore to chat window", exact=True).click()
                frame = frame_for(page)
                assert frame.evaluate("window.fixtureDirection") == direction
                identity = frame.evaluate("window.fixtureSession")
                assert frame.evaluate("window.fixtureOptions.domain") == "https://europe.directline.botframework.com/v3/directline"
                assert len([call for call in calls if "/directline/token" in call["url"]]) == 1
                box = chat.bounding_box()
                assert box["x"] >= -1 and box["x"] + box["width"] <= width + 1

                page.get_by_role("button", name="Expand to full screen", exact=True).click()
                expect(chat).to_have_attribute("aria-modal", "true")
                full_box = chat.bounding_box()
                assert abs(full_box["x"]) <= 1 and abs(full_box["y"]) <= 1
                assert abs(full_box["width"] - width) <= 1 and abs(full_box["height"] - 900) <= 1
                assert frame_for(page).evaluate("window.fixtureSession") == identity
                page.get_by_role("button", name="Restore to chat window", exact=True).click()
                assert frame_for(page).evaluate("window.fixtureSession") == identity
                page.get_by_role("button", name="Close assistant", exact=True).click()
                expect(chat).not_to_be_visible()
                expect(page.get_by_role("button", name="Ask Partner assistant", exact=True)).to_be_focused()
                page.get_by_role("button", name="Ask Partner assistant", exact=True).click()
                assert frame_for(page).evaluate("window.fixtureSession") == identity

                frame.evaluate("""url => {
                  const activity = { text: 'Authenticated reply', attachments: [
                    { contentType: 'application/vnd.microsoft.card.oauth', content: { tokenPostResource: { sasUrl: url } } }
                  ] };
                  window.fixtureDispatch({ type: 'DIRECT_LINE/INCOMING_ACTIVITY', payload: { activity } });
                  window.fixtureDispatch({ type: 'DIRECT_LINE/INCOMING_ACTIVITY', payload: { activity } });
                }""", AUTH_URL)
                frame.wait_for_function("window.fixtureActions.some(action => action.payload?.activity?.text === 'Authenticated reply')")
                assert len([call for call in calls if call["url"] == AUTH_URL]) == 1
                assert any(call.get("csrf") == "fixture-csrf" for call in calls)

                frame.evaluate("""() => window.fixtureDispatch({
                  type: 'DIRECT_LINE/INCOMING_ACTIVITY', payload: { activity: { attachments: [
                    { contentType: 'application/vnd.microsoft.card.oauth', content: { tokenPostResource: { sasUrl: 'https://untrusted.invalid/steal' } } }
                  ] } }
                })""")
                expect(frame.get_by_role("alert")).to_contain_text("invalid response")
                expect(page.get_by_role("button", name="Reconnect assistant")).to_be_visible()
                assert frame.evaluate("window.fixtureEnded")
                page.get_by_role("button", name="Reconnect assistant").click()
                page.frame_locator('iframe[src="/bot-chat.html"]').get_by_role("textbox").wait_for()
                assert frame_for(page).evaluate("window.fixtureSession") != identity
                context.close()
                print(f"PASS runtime chat, lifecycle, SSO and errors: {width}px {direction}")

            context = browser.new_context(viewport={"width": 1440, "height": 900})
            context.add_init_script(INIT)
            endpoints(context)
            page = context.new_page()
            page.goto(BASE)
            page.wait_for_load_state("networkidle")
            question = "How do I accept a distributed opportunity?"
            page.get_by_role("combobox", name="Search the partner program").fill(question)
            page.get_by_role("button", name="Ask Partner assistant", exact=True).click()
            page.frame_locator('iframe[src="/bot-chat.html"]').get_by_role("textbox").wait_for()
            frame = frame_for(page)
            wait_sent(frame, question)
            page.get_by_role("button", name="Restore to chat window", exact=True).click()
            frame.wait_for_timeout(100)
            assert frame.evaluate(
                "question => window.fixtureActions.filter(action => action.type === 'WEB_CHAT/SEND_MESSAGE' && action.payload.text === question).length",
                question,
            ) == 1
            page.get_by_role("button", name="New chat", exact=True).click()
            page.frame_locator('iframe[src="/bot-chat.html"]').get_by_role("textbox").wait_for()
            assert not frame_for(page).evaluate("window.fixtureActions.some(action => action.type === 'WEB_CHAT/SEND_MESSAGE')")
            context.close()
            print("PASS queued search question is sent once; new chat clears it")

            context = browser.new_context()
            context.add_init_script(INIT)
            endpoints(context, status=404)
            page = context.new_page()
            page.goto(BASE)
            page.wait_for_load_state("networkidle")
            page.get_by_role("button", name="Ask Partner assistant", exact=True).click()
            expect(page.frame_locator('iframe[src="/bot-chat.html"]').get_by_role("alert")).to_contain_text("publish the agent")
            expect(page.get_by_role("button", name="Reconnect assistant")).to_be_visible()
            context.close()
            print("PASS unpublished agent shows explicit setup error")

            context = browser.new_context(viewport={"width": 1440, "height": 900})
            page = context.new_page()
            page.goto(BASE)
            page.wait_for_load_state("networkidle")
            page.get_by_role("button", name="Ask Partner assistant", exact=True).click()
            expect(page.get_by_role("dialog", name="Partner assistant", exact=True)).to_be_visible()
            assert page.locator('iframe[src="/bot-chat.html"]').count() == 0
            context.close()
            print("PASS mock mode retains the existing assistant")

            # Exercise the actual vendored SDK under a same-origin script policy.
            context = browser.new_context()
            context.add_init_script(INIT.split("if (location.pathname")[0])
            endpoints(context)
            context.route("**/bot-chat.html", lambda route: route.fulfill(
                response=route.fetch(),
                headers={"Content-Security-Policy": "script-src 'self' 'unsafe-eval'"},
            ))
            activities = []

            def directline(route):
                request = route.request
                if request.url.endswith("/activities") and request.method == "POST":
                    activities.append(request.post_data_json)
                    route.fulfill(json={"id": "activity-" + str(len(activities))})
                else:
                    route.fulfill(json={
                        "conversationId": "fixture-conversation", "token": "fixture-token", "expires_in": 3600,
                        "streamUrl": "wss://europe.directline.botframework.com/fixture-stream",
                    })

            context.route("https://europe.directline.botframework.com/**", directline)
            page = context.new_page()
            page.route_web_socket("wss://europe.directline.botframework.com/fixture-stream", lambda socket: socket.send(json.dumps({"activities": [], "watermark": "0"})))
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(BASE)
            page.wait_for_load_state("networkidle")
            page.get_by_role("button", name="Ask Partner assistant", exact=True).click()
            textbox = page.frame_locator('iframe[src="/bot-chat.html"]').get_by_role("textbox")
            expect(textbox).to_be_visible(timeout=20000)
            textbox.fill("Hello Partner assistant")
            textbox.press("Enter")
            frame = frame_for(page)
            frame.wait_for_timeout(1000)
            assert any(item.get("text") == "Hello Partner assistant" for item in activities)
            assert not errors, errors
            context.close()
            print("PASS actual self-hosted Web Chat SDK sends messages under CSP")

            for width, direction in [(1440, "ltr"), (390, "ltr"), (1440, "rtl"), (390, "rtl")]:
                context = browser.new_context(viewport={"width": width, "height": 900})
                context.route("https://europe.directline.botframework.com/**", directline)
                page = context.new_page()
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.route_web_socket(
                    "wss://europe.directline.botframework.com/fixture-stream",
                    lambda socket: socket.send(json.dumps({
                        "activities": [{
                            "id": "native-greeting", "type": "message",
                            "from": {"id": "partner-bot", "role": "bot"},
                            "text": "Welcome. [Program details](https://partner.example/program)",
                        }],
                        "watermark": "1",
                    })),
                )
                page.goto(BASE)
                page.wait_for_load_state("networkidle")
                page.evaluate("direction => { document.documentElement.dir = direction; }", direction)
                page.add_style_tag(content="""
                    .pva-embedded-web-chat-window-container {
                      position: fixed; inset-block-start: 24px; inset-inline-end: 16px;
                      inline-size: min(400px, calc(100vw - 32px));
                      block-size: min(720px, calc(100dvh - 48px));
                      display: flex; flex-direction: column; z-index: 1100;
                    }
                    .pva-embedded-web-chat-window-container[hidden] { display: none; }
                    .pages-chatbot-header {
                      display: flex; align-items: center; justify-content: space-between;
                      background: #315; color: white; font-family: Calibri, sans-serif;
                    }
                    .pva-embedded-web-chat-window { flex: 1; min-block-size: 0; }
                    .pva-embedded-web-chat-widget {
                      position: fixed; inset-block-end: 16px; inset-inline-end: 16px;
                      inline-size: 48px; block-size: 48px;
                    }
                """)
                page.evaluate("""() => {
                    const widget = document.createElement('section');
                    widget.className = 'pva-floating-style';
                    widget.innerHTML = `
                      <section class="pva-embedded-web-chat-window-container"
                        role="dialog" aria-label="Platform Copilot">
                        <header class="pages-chatbot-header">
                          <h2>Partner assistant</h2>
                          <button aria-label="Minimize Copilot">X</button>
                        </header>
                        <div class="pva-embedded-web-chat-window"></div>
                        <footer class="pva-privacy-message">
                          <p>AI-generated answers can be wrong. Check important details.</p>
                        </footer>
                      </section>
                      <button class="pva-embedded-web-chat-widget"
                        aria-label="Open floating Copilot">AI</button>`;
                    document.body.append(widget);
                    const dialog = widget.querySelector('[role="dialog"]');
                    widget.querySelector('[aria-label="Minimize Copilot"]').onclick = () => { dialog.hidden = true; };
                    widget.querySelector('[aria-label="Open floating Copilot"]').onclick = () => { dialog.hidden = false; };
                }""")
                page.add_script_tag(url=BASE + "/webchat-4.18.0.js")
                page.evaluate("""direction => {
                    window.WebChat.renderWebChat({
                      directLine: window.WebChat.createDirectLine({
                        domain: 'https://europe.directline.botframework.com/v3/directline',
                        token: 'fixture-token'
                      }),
                      dir: direction, locale: 'en-US', styleOptions: { hideUploadButton: true }
                    }, document.querySelector('.pva-embedded-web-chat-window'));
                }""", direction)
                widget = page.locator(".pva-floating-style")
                expect(widget.get_by_role("link", name="Program details")).to_be_visible()
                textbox = widget.get_by_role("textbox")
                question = "\u0645\u0631\u062d\u0628\u0627 Partner program " + "opportunity-" * 12
                textbox.fill(question)
                textbox.press("Enter")
                expect(widget.locator(".webchat__bubble--from-user")).to_be_visible()
                styles = widget.evaluate("""widget => {
                    const style = selector => getComputedStyle(widget.querySelector(selector));
                    const header = style('.pages-chatbot-header');
                    const user = style('.webchat__bubble--from-user .webchat__bubble__content');
                    const bot = style('.webchat__bubble:not(.webchat__bubble--from-user) .webchat__bubble__content');
                    const link = style('.webchat__bubble__content a');
                    const input = style('.webchat__send-box-text-box__input');
                    const panel = widget.querySelector('[role="dialog"]').getBoundingClientRect();
                    return {
                      header: header.backgroundColor, title: header.color,
                      user: user.backgroundColor, text: user.color,
                      bot: bot.backgroundColor, radius: user.borderRadius, border: user.borderTopWidth,
                      font: user.fontFamily, link: link.color, inputSize: input.fontSize,
                      direction: getComputedStyle(widget).direction,
                      fits: panel.left >= 0 && panel.right <= innerWidth &&
                        [...widget.querySelectorAll('.webchat__bubble__content')].every(element => {
                          const box = element.getBoundingClientRect();
                          return box.left >= panel.left && box.right <= panel.right;
                        })
                    };
                }""")
                assert styles["header"] == styles["bot"] == "rgb(255, 255, 255)", styles
                assert styles["title"] == "rgb(20, 45, 64)", styles
                assert styles["user"] == "rgb(237, 242, 245)", styles
                assert styles["text"] == "rgb(36, 59, 77)", styles
                assert styles["link"] == "rgb(0, 108, 112)", styles
                assert styles["radius"] == "8px" and "Segoe UI" in styles["font"], styles
                assert styles["border"] == "0px", styles
                assert styles["inputSize"] == "16px" and styles["direction"] == direction, styles
                assert styles["fits"], styles
                page.add_script_tag(path=os.path.join(os.path.dirname(__file__), "..", "..", "node_modules", "axe-core", "axe.min.js"))
                violations = page.evaluate("""async () => {
                    const result = await axe.run(document.querySelector('.pva-floating-style'), {
                      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }
                    });
                    return result.violations.filter(item => ['critical', 'serious'].includes(item.impact))
                      .map(item => ({ id: item.id, impact: item.impact, targets: item.nodes.map(node => node.target) }));
                }""")
                assert not violations, violations
                evidence = os.environ.get("BOT_THEME_EVIDENCE")
                if evidence:
                    widget.get_by_role("dialog", name="Platform Copilot", exact=True).screenshot(path=os.path.join(evidence, f"native-bot-{width}-{direction}.png"))
                widget.get_by_role("button", name="Minimize Copilot").focus()
                page.keyboard.press("Enter")
                expect(widget.get_by_role("dialog", name="Platform Copilot", exact=True)).not_to_be_visible()
                widget.get_by_role("button", name="Open floating Copilot").focus()
                page.keyboard.press("Enter")
                expect(widget.get_by_role("dialog", name="Platform Copilot", exact=True)).to_be_visible()
                assert not errors, errors
                context.close()
                print(f"PASS platform floating widget Fluent theme: {width}px {direction}")
        finally:
            browser.close()


if __name__ == "__main__":
    run()
