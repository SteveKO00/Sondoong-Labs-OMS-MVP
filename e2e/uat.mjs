/**
 * Kịch bản UAT chạy trên trình duyệt thật (headless Chrome) với app đang chạy.
 *   BASE_URL (mặc định http://localhost:3000), CHROME_PATH (đường dẫn Chrome/Edge trên máy bạn)
 * Chạy: npm run e2e. Ảnh chụp và kết quả ghi vào docs/reports/uat/.
 * Lưu ý: kịch bản bấm "Reset dữ liệu demo" lúc đầu và lúc cuối.
 */
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = path.resolve("docs/reports/uat");
fs.mkdirSync(OUT, { recursive: true });

async function chromeOptions() {
  if (process.env.CHROME_PATH) return { executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] };
  try {
    const { default: chromium } = await import("@sparticuz/chromium");
    return { executablePath: await chromium.executablePath(), args: chromium.args };
  } catch {
    const guesses = [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/usr/bin/google-chrome",
    ];
    const found = guesses.find((g) => fs.existsSync(g));
    if (!found) throw new Error("Không tìm thấy Chrome. Đặt biến CHROME_PATH.");
    return { executablePath: found, args: ["--no-sandbox"] };
  }
}

const browser = await puppeteer.launch({ headless: true, ...(await chromeOptions()) });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e)));
page.on("console", (m) => m.type() === "error" && pageErrors.push(m.text()));
/** Hộp hỏi lại (window.confirm) trước thao tác khó hoàn tác: ghi lại câu hỏi rồi đồng ý. */
const dialogs = [];
page.on("dialog", async (d) => {
  dialogs.push(d.message());
  await d.accept();
});
const lastDialog = () => dialogs.at(-1) ?? "";

const results = [];
let current = "";
function check(cond, what, detail = "") {
  results.push({ id: current, ok: Boolean(cond), what, detail: cond ? "" : String(detail) });
  console.log(`${cond ? "  ok  " : " FAIL "} ${current} ${what}${cond ? "" : ` -> ${detail}`}`);
}
const eq = (actual, expected, what) => check(actual === expected, what, `nhận "${actual}", mong đợi "${expected}"`);

const settle = () => page.waitForNetworkIdle({ idleTime: 400, timeout: 20000 }).catch(() => {});
async function go(url) {
  await page.goto(BASE + url, { waitUntil: "networkidle0" });
}
async function act(name) {
  await page.click(`button[data-action="${name}"]`);
  await settle();
  await new Promise((r) => setTimeout(r, 150));
  await settle();
}
async function setRole(role) {
  await page.select("#role", role);
  await settle();
  await new Promise((r) => setTimeout(r, 200));
}
const text = (sel) => page.$eval(sel, (el) => el.textContent.trim()).catch(() => null);
const attr = (sel, name) => page.$eval(sel, (el, n) => el.getAttribute(n), name).catch(() => null);
const exists = async (sel) => (await page.$(sel)) !== null;
const alertText = () => text('[role="alert"]');
const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
async function fill(sel, value) {
  await page.focus(sel);
  await page.$eval(sel, (el) => el.select());
  await page.keyboard.press("Backspace");
  if (value !== "") await page.type(sel, String(value));
}
/** Đọc 1 dòng tồn kho ở trang /inventory theo SKU. */
async function stock(sku) {
  await go("/inventory");
  return page.$eval(`tr[data-sku="${sku}"]`, (tr) => {
    const num = (c) => Number(tr.querySelector(`[data-col="${c}"]`).textContent.trim().replace("—", "0"));
    return {
      href: tr.querySelector("a").getAttribute("href"),
      onHand: num("onHand"),
      reserved: num("reserved"),
      available: num("available"),
      incoming: num("incoming"),
      flag: tr.querySelector('[data-col="flag"]').textContent.trim(),
    };
  });
}
async function productId(sku) {
  return Number((await stock(sku)).href.split("/").pop());
}
async function setLine(index, pid, uom, qty) {
  const row = `tr[data-line="${index}"]`;
  await page.select(`${row} select[aria-label="Sản phẩm"]`, String(pid));
  await page.select(`${row} select[aria-label="Đơn vị"]`, uom);
  await fill(`${row} input[aria-label="Số lượng"]`, qty);
}
async function dashboardStats() {
  await go("/");
  return page.$$eval("[data-stat]", (els) => els.map((e) => Number(e.textContent.trim())));
}
const orderId = () => Number(new URL(page.url()).pathname.split("/").pop());

try {
  // ---------- U-0: reset về trạng thái ban đầu ----------
  current = "U-0";
  await go("/");
  await setRole("ADMIN");
  await act("reset");
  check(lastDialog().includes("trạng thái demo ban đầu"), "Reset có hộp hỏi lại", lastDialog());
  eq((await dashboardStats()).join("/"), "1/2/2/2", "sau reset: 1 nháp, 2 chờ xuất, 2 chờ thu tiền, 2 SKU sắp hết");
  await shot("u0-dashboard");

  // ---------- U-1: đơn sỉ trọn vòng đời ----------
  current = "U-1";
  await setRole("SALES");
  const p246 = await productId("LNS246");
  const s0 = await stock("LNS246");
  await go("/orders/new");
  await page.select('select[name="customerId"]', await page.$eval('select[name="customerId"] option:nth-child(2)', (o) => o.value));
  await setLine(0, p246, "CARTON", 3);
  await shot("u1-order-form");
  await act("save-order");
  const o1 = orderId();
  check(Number.isInteger(o1) && o1 > 7, "tạo đơn nháp và chuyển sang trang chi tiết", page.url());
  eq(await attr("[data-order-status]", "data-order-status"), "DRAFT", "đơn mới ở trạng thái nháp");
  eq(await text("[data-order-total]"), "$143.64", "tổng tiền 3 thùng x $47.88");
  eq(await attr("[data-invoice-status]", "data-invoice-status"), "NONE", "đơn nháp chưa có hoá đơn");
  let s = await stock("LNS246");
  eq(`${s.onHand}/${s.reserved}`, `${s0.onHand}/${s0.reserved}`, "đơn nháp không ảnh hưởng tồn kho");

  await go(`/orders/${o1}`);
  await act("confirm");
  eq(await attr("[data-order-status]", "data-order-status"), "CONFIRMED", "xác nhận xong: đã xác nhận");
  eq(await attr("[data-invoice-status]", "data-invoice-status"), "ISSUED", "hoá đơn được sinh, chưa thanh toán");
  check(!(await exists('button[data-action="ship"]')), "Sales không thấy nút Xuất kho");
  s = await stock("LNS246");
  eq(`${s.onHand}/${s.reserved}/${s.available}`, `${s0.onHand}/${s0.reserved + 36}/${s0.available - 36}`, "xác nhận: giữ 36 lẻ, tồn thực không đổi");

  await setRole("WAREHOUSE");
  await go(`/orders/${o1}`);
  check(!(await exists('button[data-action="cancel"]')), "Kho không thấy nút Huỷ đơn");
  await act("ship");
  eq(await attr("[data-order-status]", "data-order-status"), "SHIPPED", "xuất kho xong: đã xuất kho");
  s = await stock("LNS246");
  eq(`${s.onHand}/${s.reserved}`, `${s0.onHand - 36}/${s0.reserved}`, "xuất kho: tồn thực giảm 36, nhả giữ hàng");
  await go(s.href);
  eq(await text('tbody tr[data-move]:first-child [data-col="delta"]'), "-36", "sổ kho có dòng xuất bán -36 trên cùng");
  eq(await attr("tbody tr[data-move]:first-child", "data-move"), "SALE_OUT", "loại dòng sổ kho là xuất bán");
  await shot("u1-ledger");

  await setRole("SALES");
  await go(`/orders/${o1}`);
  await act("complete");
  eq(await attr("[data-order-status]", "data-order-status"), "COMPLETED", "hoàn tất đơn");
  eq(await attr("[data-invoice-status]", "data-invoice-status"), "PAID", "hoá đơn đã thanh toán");
  check(!(await exists('button[data-action="cancel"]')), "đơn hoàn tất không còn nút huỷ");
  await shot("u1-order-completed");

  // ---------- U-2: xác nhận đơn thiếu hàng ----------
  current = "U-2";
  await go("/orders?status=DRAFT");
  await page.click("tbody a");
  await page.waitForSelector("[data-order-status]");
  check((await text("[data-shortage]"))?.includes("LNS274"), "trang đơn nháp cảnh báo trước LNS274 thiếu hàng", await text("[data-shortage]"));
  const before274 = await stock("LNS274");
  await go("/orders?status=DRAFT");
  await page.click("tbody a");
  await page.waitForSelector("[data-order-status]");
  await act("confirm");
  const a2 = await alertText();
  check(a2?.includes("LNS274 cần 60, khả dụng 40"), "bấm xác nhận: báo đúng SKU, số cần, số khả dụng", a2);
  eq(await attr("[data-order-status]", "data-order-status"), "DRAFT", "đơn vẫn là nháp");
  await shot("u2-shortage");
  const after274 = await stock("LNS274");
  eq(JSON.stringify(after274), JSON.stringify(before274), "tồn kho không đổi");

  // ---------- U-3: nhập đơn sàn, rồi nhập trùng ----------
  current = "U-3";
  const p301 = await productId("LNS301");
  const s301 = await stock("LNS301");
  const importOrder = async () => {
    await go("/orders/new?channel=ECOMMERCE");
    await fill('input[name="externalOrderId"]', "WM-UAT-0001");
    await fill('input[name="buyerName"]', "UAT Buyer");
    await fill('input[name="shipTo"]', "99 UAT Street, Houston, TX");
    await setLine(0, p301, "UNIT", 2);
    await act("save-order");
  };
  await importOrder();
  eq(await attr("[data-order-status]", "data-order-status"), "CONFIRMED", "đơn sàn đủ hàng vào thẳng đã xác nhận");
  eq(await text("[data-order-total]"), "$14.22", "tổng tiền 2 x $7.11");
  eq(await attr("[data-invoice-status]", "data-invoice-status"), "ISSUED", "đơn sàn cũng có hoá đơn");
  await shot("u3-ecommerce-order");
  eq((await stock("LNS301")).reserved, s301.reserved + 2, "giữ 2 lẻ cho đơn sàn");
  await importOrder();
  const a3 = await alertText();
  check(a3?.includes("đã tồn tại"), "nhập lại cùng mã đơn sàn bị chặn", a3);
  check(page.url().includes("/orders/new"), "vẫn ở form nhập, không tạo đơn thứ 2", page.url());
  await shot("u3-duplicate");
  await go("/orders");
  eq(await page.$$eval("tbody tr", (r) => r.length), 9, "tổng số đơn là 9 (7 seed + U-1 + U-3)");

  // ---------- U-4: huỷ đơn đã xác nhận ----------
  current = "U-4";
  const s2014 = await stock("LNS_F2014");
  await go("/orders/4");
  eq(await attr("[data-order-status]", "data-order-status"), "CONFIRMED", "SO-000004 đang ở trạng thái đã xác nhận");
  await act("cancel");
  check(lastDialog().includes("Huỷ đơn SO-000004"), "huỷ đơn có hộp hỏi lại", lastDialog());
  eq(await attr("[data-order-status]", "data-order-status"), "CANCELLED", "đơn đã huỷ");
  eq(await attr("[data-invoice-status]", "data-invoice-status"), "VOID", "hoá đơn chuyển sang đã huỷ");
  const s2014b = await stock("LNS_F2014");
  eq(`${s2014b.onHand}/${s2014b.reserved}`, `${s2014.onHand}/${s2014.reserved - 30}`, "nhả 30 lẻ đã giữ, tồn thực không đổi");

  // ---------- U-5: cảnh báo -> PO đề xuất -> đặt -> nhận ----------
  current = "U-5";
  await setRole("WAREHOUSE");
  await go("/");
  const lowSkus = await page.$$eval("[data-low-sku]", (els) => els.map((e) => e.getAttribute("data-low-sku")));
  eq(lowSkus.join(","), "LNS274,LNS_F2015", "danh sách sắp hết đúng 2 SKU");
  const checks = await page.$$eval('[data-low-sku] input[type="checkbox"]', (els) => els.map((e) => e.checked));
  eq(checks.join(","), "true,false", "SKU đã có hàng đang về (LNS_F2015) mặc định không chọn");
  await act("suggest-po");
  check((await alertText())?.includes("nhà cung cấp"), "quên chọn nhà cung cấp thì báo lỗi", await alertText());
  await page.select('select[name="supplierId"]', await page.$eval('select[name="supplierId"] option:nth-child(2)', (o) => o.value));
  await shot("u5-low-stock");
  await act("suggest-po");
  check(/\/purchase-orders\/\d+$/.test(page.url()), "tạo đơn nhập đề xuất và chuyển sang trang chi tiết", page.url());
  const poUrl = new URL(page.url()).pathname;
  eq(await attr("[data-po-status]", "data-po-status"), "DRAFT", "đơn nhập đề xuất ở trạng thái nháp");
  check((await text('tr[data-po-sku="LNS274"]'))?.includes("10 thùng"), "đề xuất 10 thùng LNS274", await text('tr[data-po-sku="LNS274"]'));
  await act("place");
  eq(await attr("[data-po-status]", "data-po-status"), "ORDERED", "đã đặt hàng");
  let s274 = await stock("LNS274");
  eq(`${s274.onHand}/${s274.incoming}`, "40/100", "đặt hàng: tồn chưa đổi, đang về 100 lẻ");
  await go(poUrl);
  await fill('input[aria-label="Số thực nhận LNS274"]', 9);
  await shot("u5-receive");
  await act("receive");
  eq(await attr("[data-po-status]", "data-po-status"), "RECEIVED", "đã nhận hàng");
  s274 = await stock("LNS274");
  eq(`${s274.onHand}/${s274.incoming}/${s274.flag}`, "130/0/Đủ hàng", "nhận 9 thùng: tồn 130, hết đang về, cờ tắt");
  await go(s274.href);
  eq(await text('tbody tr[data-move]:first-child [data-col="delta"]'), "+90", "sổ kho có dòng nhập kho +90");
  eq(await attr("tbody tr[data-move]:first-child", "data-move"), "RECEIPT_IN", "loại dòng sổ kho là nhập kho");
  await go(poUrl);
  check(!(await exists('button[data-action="receive"]')), "đơn đã nhận không còn nút Nhận hàng");

  // ---------- U-6: điều chỉnh kiểm kê và hàng huỷ ----------
  current = "U-6";
  const s233 = await stock("LNS233");
  await go(s233.href);
  const adjust = async (kind, qty, uom, note) => {
    await page.select('select[name="kind"]', kind);
    await fill('input[name="qty"]', qty);
    await page.select('select[name="uom"]', uom);
    await fill('input[name="note"]', note);
    await act("adjust");
  };
  await adjust("DAMAGE", 3, "UNIT", "Hàng móp khi bốc xếp");
  eq(await attr("tbody tr[data-move]:first-child", "data-move"), "DAMAGE_OUT", "ghi hàng huỷ vào sổ kho");
  eq(await text('tbody tr[data-move]:first-child [data-col="delta"]'), "-3", "hàng huỷ -3");
  eq(await text('tbody tr[data-move]:first-child [data-col="note"]'), "Hàng móp khi bốc xếp", "lý do được lưu");
  await adjust("INCREASE", 1, "CARTON", "Kiểm kê thừa 1 thùng");
  eq(await text('tbody tr[data-move]:first-child [data-col="delta"]'), "+48", "kiểm kê tăng 1 thùng = +48 lẻ");
  eq(Number(await text('[data-stock="onHand"]')), s233.onHand + 45, "tồn thực = ban đầu - 3 + 48");
  await adjust("DECREASE", 1, "UNIT", "");
  check((await alertText())?.includes("lý do"), "thiếu lý do thì bị từ chối", await alertText());
  await shot("u6-adjust");
  const s301b = await stock("LNS301");
  await go(s301b.href);
  await adjust("DECREASE", s301b.available + 1, "UNIT", "Thử giảm quá số đang giữ");
  check((await alertText())?.includes("đang giữ"), "không cho giảm tồn xuống dưới số đang giữ", await alertText());
  eq(Number(await text('[data-stock="onHand"]')), s301b.onHand, "tồn không đổi sau khi bị từ chối");
  const csv = await page.evaluate(async () => (await fetch("/inventory/export")).text());
  check(csv.includes("DAMAGE_OUT") && csv.includes("Hàng móp khi bốc xếp"), "xuất sổ kho CSV có dòng hàng huỷ vừa ghi", csv.slice(0, 120));

  // ---------- U-12: nhận vượt số đặt phải xác nhận ----------
  current = "U-12";
  await go("/purchase-orders/2");
  eq(await attr("[data-po-status]", "data-po-status"), "ORDERED", "PO-000002 đang chờ nhận");
  const recvInputs = await page.$$eval('input[aria-label^="Số thực nhận"]', (els) => els.map((e) => e.getAttribute("aria-label")));
  for (const label of recvInputs) await fill(`input[aria-label="${label}"]`, 999);
  await act("receive");
  check((await alertText())?.includes("vượt"), "nhận vượt mà không tick xác nhận thì bị chặn", await alertText());
  eq(await attr("[data-po-status]", "data-po-status"), "ORDERED", "đơn nhập vẫn chờ nhận");
  await page.click('input[data-field="allow-over-receive"]');
  await act("receive");
  eq(await attr("[data-po-status]", "data-po-status"), "RECEIVED", "tick xác nhận thì nhận được");

  // ---------- U-7: in hoá đơn ----------
  current = "U-7";
  await go(`/orders/${o1}`);
  await page.click("[data-invoice-status] a");
  await page.waitForSelector("[data-invoice]");
  const inv = await text("[data-invoice]");
  for (const part of ["INVOICE", "INV-", "LNS Wholesale", "Bill to", "Ship to", "LNS246", "Sriracha Chilli Sauce 830G", "3 thùng", "$47.88"]) {
    check(inv.includes(part), `hoá đơn có "${part}"`);
  }
  eq(await text("[data-invoice-total]"), "$143.64", "tổng hoá đơn khớp đơn hàng");
  await shot("u7-invoice");
  await page.emulateMediaType("print");
  const headerHidden = await page.$eval("header", (el) => getComputedStyle(el).display === "none");
  check(headerHidden, "bản in ẩn thanh điều hướng");
  await page.pdf({ path: path.join(OUT, "u7-invoice.pdf"), format: "Letter" });
  check(fs.statSync(path.join(OUT, "u7-invoice.pdf")).size > 5000, "xuất được file PDF hoá đơn");
  await page.emulateMediaType("screen");

  // ---------- U-10: danh mục và phân quyền ----------
  current = "U-10";
  await go("/products");
  check(!(await page.$$eval("a", (as) => as.some((a) => a.textContent.includes("Thêm sản phẩm")))), "Sales không thấy nút Thêm sản phẩm");
  await setRole("ADMIN");
  await go("/products/new");
  await fill('input[name="sku"]', "LNS900");
  await fill('input[name="name"]', "UAT Rice Cracker 100G");
  await fill('input[name="specText"]', "100GR x 20");
  await fill('input[name="price_UNIT"]', "1.50");
  await fill('input[name="unitsPerCarton"]', "20");
  await fill('input[name="price_CARTON"]', "25");
  await fill('input[name="reorderLevel"]', "40");
  await fill('input[name="reorderQty"]', "200");
  await act("save-product");
  check((await text('tr[data-product-sku="LNS900"]'))?.includes("$25.00"), "tạo sản phẩm mới, hiện trong bảng giá", page.url());
  const s900 = await stock("LNS900");
  eq(`${s900.onHand}/${s900.flag}`, "0/Sắp hết", "sản phẩm mới có tồn 0 và được gắn cờ sắp hết");
  await go("/products");
  await page.click('tr[data-product-sku="LNS217"] a');
  await page.waitForSelector('input[name="price_CARTON"]');
  await fill('input[name="price_CARTON"]', "25.50");
  await act("save-product");
  check((await text('tr[data-product-sku="LNS217"] [data-col="cartonPrice"]'))?.startsWith("$25.50"), "sửa giá thùng LNS217 thành $25.50");
  await go("/orders/1");
  eq(await text("[data-order-total]"), "$610.92", "đơn cũ SO-000001 giữ nguyên giá đã chốt (10 thùng LNS217 vẫn $24.00)");
  await shot("u10-products");

  // ---------- U-9: màn hình điện thoại ----------
  current = "U-9";
  await page.setViewport({ width: 390, height: 844, isMobile: true });
  for (const url of ["/", "/orders", "/orders/1", "/orders/new", "/inventory", "/purchase-orders", "/products", "/invoices/1", "/uat"]) {
    await go(url);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 1, `điện thoại 390px: ${url} không tràn ngang`, `tràn ${overflow}px`);
  }
  await go("/");
  await shot("u9-mobile-dashboard");
  await go("/orders/new");
  await shot("u9-mobile-order-form");
  await page.setViewport({ width: 1280, height: 900 });

  // ---------- U-11: trang kịch bản UAT ----------
  current = "U-11";
  await go("/uat");
  eq(await page.$$eval("[data-uat]", (els) => els.length), 11, "trang Kịch bản UAT có 11 kịch bản");
  const starts = await page.$$eval("[data-uat] a", (as) => as.map((a) => a.getAttribute("href")));
  for (const href of [...new Set(starts)]) {
    const res = await page.goto(BASE + href, { waitUntil: "networkidle0" });
    check(res.status() === 200, `liên kết bắt đầu ${href} mở được`, res.status());
  }
  await go("/uat");
  await shot("u11-uat-page");

  // ---------- U-13: thêm khách sỉ rồi lên đơn ----------
  current = "U-13";
  await setRole("SALES");
  await go("/customers");
  await fill('input[data-field="code"]', "C-900");
  await fill('input[data-field="name"]', "Saigon Mart Test");
  await fill('input[data-field="address"]', "9 Test Rd, Houston, TX");
  await act("save-partner");
  check(await exists('tr[data-customer-code="C-900"]'), "khách mới hiện trong danh sách", page.url());
  await go("/orders/new");
  const custValue = await page.$$eval('select[name="customerId"] option', (os) => os.find((o) => o.textContent.includes("Saigon Mart Test"))?.value ?? "");
  check(custValue !== "", "khách mới có trong bảng chọn khi lên đơn");
  await page.select('select[name="customerId"]', custValue);
  await setLine(0, p246, "UNIT", 2);
  await act("save-order");
  eq(await attr("[data-order-status]", "data-order-status"), "DRAFT", "tạo được đơn nháp cho khách mới");
  check((await page.content()).includes("Saigon Mart Test"), "đơn hiện tên khách mới");
  await setRole("ADMIN");

  // ---------- U-8: reset ----------
  current = "U-8";
  await go("/");
  await act("reset");
  eq((await dashboardStats()).join("/"), "1/2/2/2", "sau reset: số liệu tổng quan về như ban đầu");
  await go("/orders");
  eq(await page.$$eval("tbody tr", (r) => r.length), 7, "còn đúng 7 đơn seed");
  const sEnd = await stock("LNS246");
  eq(`${sEnd.onHand}/${sEnd.reserved}`, `${s0.onHand}/${s0.reserved}`, "tồn LNS246 về như ban đầu");
  await go("/products");
  check(!(await exists('tr[data-product-sku="LNS900"]')), "sản phẩm tạo thử đã bị xoá");
  await go("/customers");
  check(!(await exists('tr[data-customer-code="C-900"]')), "khách tạo thử đã bị xoá");

  current = "CHUNG";
  check(pageErrors.length === 0, "không có lỗi JavaScript trên trình duyệt", pageErrors.slice(0, 3).join(" | "));
} catch (e) {
  check(false, "kịch bản dừng giữa chừng", `${e?.message ?? e} @ ${page.url()}`);
  await shot("error").catch(() => {});
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ base: BASE, total: results.length, failed: failed.length, results }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} kiểm tra đạt`);
process.exit(failed.length ? 1 : 0);
