from playwright.sync_api import sync_playwright,expect
import os
from pathlib import Path
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),headless=True,args=["--no-sandbox","--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":1440,"height":920},device_scale_factor=1)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.goto(os.environ.get("MACRO_TEST_URL","http://127.0.0.1:8123/"),wait_until="domcontentloaded",timeout=60000)
    page.get_by_role("button",name="Abrir asistente").click(timeout=60000)
    panel=page.locator("#macro-ai-panel")
    expect(panel).to_be_visible(timeout=60000)
    expect(panel.get_by_role("log")).to_be_visible()
    box=panel.get_by_role("textbox",name="Pregunta sobre una economía…")
    expect(box).to_be_enabled(timeout=60000)
    def ask(q):
        box.fill(q)
        send=panel.get_by_role("button",name="Enviar",exact=True)
        expect(send).to_be_enabled(timeout=15000)
        send.click()
        expect(box).to_have_value("",timeout=15000)
        expect(panel.get_by_text("Consultando datos…",exact=True)).to_have_count(0,timeout=60000)
        page.wait_for_timeout(200)
    def storage():
        return page.evaluate("""async()=>await new Promise((resolve,reject)=>{let r=indexedDB.open('macro-ai-workspace-v1',1);r.onsuccess=()=>{let q=r.result.transaction('workspaces').objectStore('workspaces').get('current');q.onsuccess=()=>{r.result.close();resolve(q.result)};q.onerror=()=>reject(q.error)};r.onerror=()=>reject(r.error)})""")
    def active():
        w=storage();return next(c for c in w["chats"] if c["id"]==w["activeId"])
    def last():
        c=active();return c["messages"][c["focus"]]["plan"]
    ask("Compara Italia, Alemania y Francia con la tasa de desempleo desde 2015 hasta 2026")
    assert set(last()["countries"])=={"ITA","DEU","FRA"},last()
    ask("Añade España a la comparativa")
    assert set(last()["countries"])=={"ITA","DEU","FRA","ESP"},last()
    assert last()["from"]=="2015" and last()["to"]=="2026",last()
    expect(panel.get_by_text("He añadido España",exact=True)).to_be_visible(timeout=10000)
    ask("Añade Japón a la comparativa")
    assert set(last()["countries"])=={"ITA","DEU","FRA","ESP","JPN"},last()
    ask("Quita Francia")
    assert set(last()["countries"])=={"ITA","DEU","ESP","JPN"},last()
    ask("Compara la deuda pública de China y Estados Unidos desde 2005 hasta 2025")
    assert last()["metric"]=="publicDebt",last()
    ask("Volvamos al primer análisis")
    assert set(last()["countries"])=={"ITA","DEU","FRA"} and last()["metric"]=="unemployment",last()
    expect(panel.get_by_text("Retomamos este análisis anterior.",exact=True)).to_be_visible(timeout=10000)
    ask("Añade Canadá")
    assert set(last()["countries"])=={"ITA","DEU","FRA","CAN"},last()
    chat_id=active()["id"]
    # Resize using real pointer mouse and check persisted geometry.
    before=panel.bounding_box()["width"]
    handle=panel.get_by_role("separator",name="Ajustar ancho del panel")
    rect=handle.bounding_box();x=rect["x"]+rect["width"]/2;y=rect["y"]+rect["height"]/2
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x-250,y,steps=12);page.mouse.up()
    page.wait_for_timeout(300)
    after=panel.bounding_box()["width"]
    assert after>before+180,(before,after)
    print("RESIZE",before,after)
    if os.environ.get("MACRO_TEST_SCREENSHOTS"): page.screenshot(path=str(Path(os.environ["MACRO_TEST_SCREENSHOTS"])/"macro-workspace-desktop.png"))
    # New chat and old history restore.
    panel.get_by_role("button",name="Nueva conversación",exact=True).first.click()
    ask("Valores del PIB de España en 2025")
    assert active()["id"]!=chat_id and last()["countries"]==["ESP"],last()
    nav=panel.get_by_role("navigation",name="Historial de chats")
    nav.get_by_role("button",name="Compara Italia, Alemania y Francia con la tasa de desempleo desde 2015 hasta 2026",exact=False).click()
    page.wait_for_timeout(300)
    assert active()["id"]==chat_id and set(last()["countries"])=={"ITA","DEU","FRA","CAN"},last()
    # rename and reload, preserve separate chats and original plan
    selected=nav.locator('[aria-current="page"]').locator("..")
    selected.get_by_role("button",name="Renombrar chat").click()
    nav.get_by_role("textbox",name="Nuevo nombre").fill("Mercado laboral europeo")
    nav.get_by_role("button",name="Guardar nombre").click()
    page.wait_for_timeout(500)
    expect(nav.get_by_text("Mercado laboral europeo",exact=True)).to_be_visible()
    page.reload(wait_until="domcontentloaded",timeout=60000)
    page.get_by_role("button",name="Abrir asistente").click(timeout=60000)
    expect(panel.get_by_role("navigation",name="Historial de chats").get_by_text("Mercado laboral europeo",exact=True)).to_be_visible(timeout=60000)
    assert active()["id"]==chat_id and set(last()["countries"])=={"ITA","DEU","FRA","CAN"}
    expect(panel).to_have_css("width",str(round(after))+"px")
    panel.get_by_role("button",name="Pantalla completa").click()
    assert panel.bounding_box()["width"]>=1430
    panel.get_by_role("button",name="Restaurar panel").click()
    assert abs(panel.bounding_box()["width"]-after)<3
    # Mobile: width fits viewport and history remains accessible.
    page.set_viewport_size({"width":390,"height":844})
    assert panel.bounding_box()["width"]<=390
    page.get_by_role("button",name="Mostrar u ocultar historial").click()
    page.wait_for_timeout(150)
    if os.environ.get("MACRO_TEST_SCREENSHOTS"): page.screenshot(path=str(Path(os.environ["MACRO_TEST_SCREENSHOTS"])/"macro-workspace-mobile.png"))
    print("CHATS",len(storage()["chats"]),"ERRORS",errors)
    assert not errors,errors
    browser.close()
    print("BROWSER_WORKSPACE_OK")
