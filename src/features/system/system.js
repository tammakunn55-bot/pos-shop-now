(function (global) {
  "use strict";
  function create(deps) {
    const { $, POSApi, toast, esc, nf, r2, uid, load, getState, getMeta, getPermissions, getPendingCount, getFailedCount } = deps;

    function info() {
      if (!$("#info")) return;
      const meta = getMeta(), state = getState(), permissions = getPermissions();
      $("#info").innerHTML = [
        ["แอป", meta.appVersion],
        ["ฐานข้อมูล", meta.projectRef + (meta.customConfig ? " (ตั้งค่าเอง)" : " (ค่าเริ่มต้น)")],
        ["ร้านค้า", meta.shopName || "ไม่พบข้อมูลร้าน"],
        ["VAT", `${(Number(meta.vatRate) * 100).toFixed(2)}%`],
        ["เวอร์ชันฐานข้อมูล", meta.dbVersion || "ไม่พบ"],
        ["ผู้ใช้", state.user ? `${esc(state.user.name)} · ${esc(state.user.role)}` : "ยังไม่มีสิทธิ์"],
        ["บิลรอส่ง", getPendingCount()],
        ["บิลไม่สำเร็จ", getFailedCount()]
      ].map(([label, value]) => `<div class="kv"><span class="m">${label}</span><span>${value}</span></div>`).join("");
      if ($("#cat-add")) $("#cat-add").disabled = !permissions.canEdit;
      if ($("#tst")) $("#tst").disabled = !permissions.canVoid;
    }

    const resultRow = (kind, title, detail) => `<li class="${kind}"><b>${kind === "ok" ? "✓" : kind === "no" ? "✗" : "!"}</b><span>${title}${detail ? `<small>${esc(detail)}</small>` : ""}</span></li>`;

    async function checkDatabase() {
      const list = $("#ul");
      list.innerHTML = "";
      const add = (kind, title, detail) => list.insertAdjacentHTML("beforeend", resultRow(kind, title, detail));
      const tables = ["products", "skus", "units", "categories", "parties", "docs", "doc_lines", "payments", "stock_moves"];
      for (const table of tables) {
        const { count, error } = await POSApi.from(table).select("*", { count: "exact", head: true });
        if (error) add("no", `ตาราง ${table}`, error.message);
        else add("ok", `ตาราง ${table}: ${count} แถว`);
      }

      // Read-only checks only: never create test sales, reverse documents, or mutate stock.
      const { data: settings, error: settingsError } = await POSApi.from("settings").select("key,value").eq("key", "schema_version").maybeSingle();
      if (settingsError) add("no", "อ่าน schema_version", settingsError.message);
      else {
        const version = settings?.value;
        add(version ? "ok" : "no", "schema_version", version ? `พบ ${String(version).replace(/^"|"$/g, "")}` : "ไม่พบค่าเวอร์ชันที่อ่านได้");
      }

      const { data: users, error: userError } = await POSApi.from("app_users").select("id,role,active").limit(5000);
      if (userError) add("no", "ตรวจบัญชีผู้ใช้", userError.message);
      else {
        const owners = users.filter(x => x.role === "OWNER" && x.active === true).length;
        add(owners ? "ok" : "no", `บัญชีผู้ใช้ ${users.length} ราย · OWNER ที่ใช้งาน ${owners} ราย`, owners ? "พบเจ้าของร้านที่ใช้งานได้" : "ยังไม่มี OWNER ที่ active — ต้องตรวจบัญชีและสิทธิ์ก่อนใช้งาน");
      }

      const { data: docs, error: docsError } = await POSApi.from("docs").select("id,doc_no,doc_type,subtotal,discount,tax,total,paid,voided").order("created_at", { ascending: false }).limit(5000);
      if (docsError) add("no", "ตรวจยอดเอกสาร", docsError.message);
      else {
        const badMath = docs.filter(d => {
          const sub = Number(d.subtotal), disc = Number(d.discount), tax = Number(d.tax), total = Number(d.total);
          return ![sub, disc, tax, total].every(Number.isFinite) || Math.abs(total - (sub - disc + tax)) > 0.011 || disc < 0 || disc > sub + 0.011;
        });
        const badPaid = docs.filter(d => {
          const paid = Number(d.paid), total = Number(d.total);
          return !Number.isFinite(paid) || !Number.isFinite(total) || paid < -0.011 || paid > total + 0.011;
        });
        add(badMath.length ? "no" : "ok", `สูตรยอดเอกสาร: ${badMath.length ? `พบผิดปกติ ${badMath.length} จาก ${docs.length}` : `ผ่าน ${docs.length} เอกสาร`}`, badMath.slice(0, 5).map(d => d.doc_no || d.id).join(", "));
        add(badPaid.length ? "no" : "ok", `ยอดชำระ: ${badPaid.length ? `พบผิดปกติ ${badPaid.length} รายการ` : "อยู่ในช่วงยอดสุทธิทุกเอกสาร"}`, badPaid.slice(0, 5).map(d => d.doc_no || d.id).join(", "));
        if (docs.length === 5000) add("warn", "ขอบเขตตรวจเอกสาร", "ตรวจเฉพาะ 5,000 เอกสารล่าสุด; ใช้รายงานฐานข้อมูลแบบเต็มสำหรับการตรวจสอบย้อนหลังทั้งหมด");
      }

      const { data: mismatches, error: stockError } = await POSApi.from("stock_check").select("code,stock,ledger").limit(100);
      if (stockError) add("no", "stock_check", stockError.message);
      else add(mismatches.length ? "no" : "ok", mismatches.length ? `พบสต็อกไม่ตรงสมุดบัญชี ${mismatches.length} รายการ` : "สต็อกตรงกับสมุดบัญชีในผลตรวจ", mismatches.slice(0, 5).map(x => `${x.code}: ${x.stock} / ${x.ledger}`).join(" · "));
      const state = getState();
      add(state.sellableCount ? "ok" : "no", `สินค้าที่ขายได้ (มีหน่วยขาย): ${state.sellableCount} จาก ${state.skuCount}`);
      add("ok", "โหมดตรวจสุขภาพ", "ตรวจแบบอ่านอย่างเดียว ไม่มีการสร้างบิล ปรับสต็อก หรือแก้ไขข้อมูลการเงิน");
    }

    async function testDocumentFlow() {
      const list = $("#ul");
      list.innerHTML = "";
      list.insertAdjacentHTML("beforeend", resultRow("ok", "ปิดการทดสอบสร้างบิลจริง", "เพื่อป้องกันเอกสารทดสอบปะปนกับยอดขายและรายงาน ระบบรุ่นนี้ใช้การตรวจแบบอ่านอย่างเดียวเท่านั้น"));
      await checkDatabase();
    }

    function init() {
      $("#chk").onclick = checkDatabase;
      $("#tst").onclick = testDocumentFlow;
    }

    return Object.freeze({ init, info, checkDatabase, testDocumentFlow });
  }
  global.POSSystemFeature = Object.freeze({ create });
})(window);
