import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { MongoClient, ObjectId } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { SMTPServer } from "smtp-server";
import { generate } from "selfsigned";

async function freePort() {
  const server = net.createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

// Exercise the actual production HTTP handlers with disposable MongoDB and STARTTLS SMTP.
test("member authentication", { timeout: 1_800_000 }, async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "electronics-auth-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const replica = await MongoMemoryReplSet.create({
    binary: { downloadDir: path.resolve(".test-cache/mongodb") },
    replSet: { count: 1 },
  });
  t.after(() => replica.stop());
  const uri = replica.getUri("club_test");
  const mongo = await new MongoClient(uri).connect();
  t.after(() => mongo.close());
  const db = mongo.db();
  const cert = await generate([{ name: "commonName", value: "localhost" }], {
    algorithm: "sha256",
    extensions: [
      { name: "basicConstraints", cA: true },
      {
        name: "subjectAltName",
        altNames: [
          { type: 2, value: "localhost" },
          { type: 7, ip: "127.0.0.1" },
        ],
      },
    ],
  });
  const certPath = path.join(directory, "mail-ca.pem");
  await writeFile(certPath, cert.cert);
  const inbox = [];
  const smtp = { mainDown: false };
  const mail = new SMTPServer({
    key: cert.private,
    cert: cert.cert,
    logger: false,
    // "fixture" is the main SMTP account and "backup" the backup; mainDown simulates the main one failing.
    onAuth(auth, session, done) {
      const main = auth.username === "fixture" && auth.password === "fixture" && !smtp.mainDown;
      const backup = auth.username === "backup" && auth.password === "backup-pass";
      done(main || backup ? null : new Error("Invalid test credentials"), { user: auth.username });
    },
    onData(stream, session, done) {
      const chunks = [];
      stream.on("data", (part) => chunks.push(part));
      stream.on("end", () => {
        const source = Buffer.concat(chunks)
          .toString()
          .replace(/=\r?\n/g, "");
        inbox.push({
          email: session.envelope.rcptTo[0].address,
          code: source.match(/\b\d{6}\b(?=<\/p>)/)?.[0],
          source,
          account: session.user,
        });
        done();
      });
    },
  });
  const mailPort = await freePort();
  await new Promise((resolve) => mail.listen(mailPort, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => mail.close(resolve)));
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const server = spawn(
    process.execPath,
    [
      "--import",
      "./tests/google-fixture.mjs",
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        NODE_ENV: "production",
        MONGODB_URI: uri,
        BETTER_AUTH_URL: url,
        BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
        SMTP_HOST: "127.0.0.1",
        SMTP_PORT: String(mailPort),
        SMTP_USER: "fixture",
        SMTP_PASSWORD: "fixture",
        SMTP_FROM: "Club <club@example.test>",
        SMTP_BACKUP_HOST: "127.0.0.1",
        SMTP_BACKUP_PORT: String(mailPort),
        SMTP_BACKUP_USER: "backup",
        SMTP_BACKUP_PASSWORD: "backup-pass",
        SMTP_BACKUP_FROM: "Club backup <backup@example.test>",
        GOOGLE_CLIENT_ID: "fixture.apps.googleusercontent.com",
        GOOGLE_CLIENT_SECRET: "fixture",
        NODE_EXTRA_CA_CERTS: certPath,
      },
    },
  );
  let logs = "";
  server.stdout.on("data", (chunk) => {
    logs += chunk;
  });
  server.stderr.on("data", (chunk) => {
    logs += chunk;
  });
  t.after(() => {
    server.kill();
  });
  async function until(check, label, timeout = 20000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const result = await check();
      if (result) return result;
      await delay(100);
    }
    throw new Error(label);
  }
  await until(async () => {
    try {
      return (await fetch(url)).ok;
    } catch {
      return false;
    }
  }, "Production server did not start");
  const jar = new Map();
  const cookie = () => [...jar].map(([k, v]) => k + "=" + v).join("; ");
  async function request(route, body, extraHeaders = {}) {
    const res = await fetch(url + route, {
      method: "POST",
      redirect: "manual",
      headers: {
        origin: url,
        "content-type": "application/json",
        cookie: cookie(),
        ...extraHeaders,
      },
      body: JSON.stringify(body),
    });
    remember(res);
    return res;
  }
  function remember(res) {
    for (const entry of res.headers.getSetCookie()) {
      const pair = entry.split(";")[0];
      const idx = pair.indexOf("=");
      jar.set(pair.slice(0, idx), pair.slice(idx + 1));
    }
  }
  const email = "member@example.test",
    password = "initial-example-password",
    nextPassword = "changed-example-password";
  const signup = {
    email,
    name: "Test Member",
    phone: "9876543210",
    college: "IIT Guwahati",
    department: "Electronics and Communication",
    year: "2nd year",
    password,
    confirmPassword: password,
    purpose: "register",
  };
  const route = "/api/member/";
  const reg = () => request(route + "request", signup);
  const login = (pw) =>
    request("/api/auth/sign-in/email", { email, password: pw });
  const verify = (purpose, code, address = email) =>
    request(route + "verify", { email: address, purpose, code });
  async function getCode(address) {
    const item = await until(
      () => inbox.find((m) => m.email === address),
      "OTP delivery failed or template did not contain a code.",
    );
    inbox.splice(inbox.indexOf(item), 1);
    assert.ok(item.code, "Expected a six-digit code in SMTP mail");
    assert.ok(!logs.includes(item.code), "OTP appeared in application logs");
    return item.code;
  }
  await t.test(
    "registration, pending access, resend cooldown and single use",
    async () => {
      const initial = await reg();
      assert.equal(initial.status, 200);
      assert.deepEqual(await initial.json(), { ok: true });
      const code = await getCode(email);
      assert.equal(await db.collection("user").countDocuments({ email }), 0);
      assert.equal((await login(password)).status, 401);
      assert.equal(
        (
          await request(route + "request", {
            email,
            purpose: "register",
            resend: true,
          })
        ).status,
        429,
      );
      const stored = await db
        .collection("otp_verifications")
        .findOne({ email, purpose: "register" });
      assert.equal(stored.otpHash.length, 64);
      assert.ok(stored.pendingPasswordHash !== password);
      assert.equal(stored.expiresAt - stored.sentAt, 300000);
      assert.equal((await verify("recover", code)).status, 400);
      const boundCookie = cookie();
      assert.equal((await verify("register", code)).status, 200);
      assert.equal(
        (
          await request(
            route + "verify",
            { email, purpose: "register", code },
            { cookie: boundCookie },
          )
        ).status,
        400,
      );
      assert.equal(
        await db
          .collection("user")
          .countDocuments({ email, emailVerified: true, role: "member" }),
        1,
      );
    },
  );
  let originalSession = "";
  await t.test(
    "password login, session persistence and protected account",
    async () => {
      const res = await login(password);
      assert.equal(res.status, 200);
      assert.ok(
        res.headers
          .getSetCookie()
          .some((c) => c.includes("HttpOnly") && c.includes("session_token")),
      );
      originalSession = cookie();
      const account = await fetch(url + "/account", {
        headers: { cookie: originalSession },
        redirect: "manual",
      });
      assert.equal(account.status, 200);
      assert.ok((await account.text()).includes("Test Member"));
      assert.equal(
        (await fetch(url + "/account", { redirect: "manual" })).status,
        307,
      );
    },
  );
  await t.test(
    "verified recovery grant, password replacement and session revocation",
    async () => {
      const replacement = {
        email,
        password: nextPassword,
        confirmPassword: nextPassword,
      };
      assert.equal(
        (await request(route + "password", replacement)).status,
        403,
      );
      assert.equal(
        (await request(route + "request", { email, purpose: "recover" }))
          .status,
        200,
      );
      const code = await getCode(email);
      assert.equal((await verify("recover", code)).status, 200);
      const grantCookie = cookie();
      assert.equal(
        (await request(route + "password", replacement)).status,
        200,
      );
      assert.equal(
        (
          await request(route + "password", replacement, {
            cookie: grantCookie,
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await fetch(url + "/account", {
            headers: { cookie: originalSession },
            redirect: "manual",
          })
        ).status,
        307,
      );
      assert.equal((await login(password)).status, 401);
      let signedIn = await login(nextPassword);
      if (signedIn.status === 429) {
        // Better Auth limits bursts of real sign-in calls, including this fast test.
        const seconds = Number(
          signedIn.headers.get("x-retry-after") ??
            signedIn.headers.get("retry-after"),
        );
        assert.ok(
          seconds >= 0 && seconds <= 15,
          "Expected a short sign-in cooldown",
        );
        await delay((seconds + 1) * 1000);
        signedIn = await login(nextPassword);
      }
      assert.equal(signedIn.status, 200);
      assert.equal((await request("/api/auth/sign-out", {})).status, 200);
      assert.equal(
        (
          await fetch(url + "/account", {
            headers: { cookie: cookie() },
            redirect: "manual",
          })
        ).status,
        307,
      );
    },
  );
  await t.test("OTP expiry, resend and invalid attempt limit", async () => {
    const address = "limits@example.test";
    assert.equal(
      (await request(route + "request", { ...signup, email: address })).status,
      200,
    );
    const first = await getCode(address);
    const collection = db.collection("otp_verifications");
    await collection.updateOne(
      { email: address },
      { $set: { expiresAt: new Date(0), sentAt: new Date(0) } },
    );
    assert.equal((await verify("register", first, address)).status, 400);
    assert.equal(
      (
        await request(route + "request", {
          email: address,
          purpose: "register",
          resend: true,
        })
      ).status,
      200,
    );
    const second = await getCode(address);
    const wrong = second === "000000" ? "000001" : "000000";
    for (let i = 0; i < 5; i++)
      assert.equal((await verify("register", wrong, address)).status, 400);
    assert.equal((await verify("register", second, address)).status, 400);
    assert.equal((await collection.findOne({ email: address })).attempts, 5);
  });
  await t.test(
    "generic account responses, origin checks and closed alternate routes",
    async () => {
      const existing = await reg();
      const absent = await request(route + "request", {
        email: "absent@example.test",
        purpose: "recover",
      });
      assert.equal(existing.status, 200);
      assert.equal(absent.status, 200);
      assert.deepEqual(await existing.json(), await absent.json());
      assert.equal(
        (
          await request(route + "request", signup, {
            origin: "https://other.example",
          })
        ).status,
        403,
      );
      for (const endpoint of [
        "request-password-reset",
        "reset-password",
        "sign-up/email",
      ]) {
        assert.equal((await request("/api/auth/" + endpoint, {})).status, 404);
      }
    },
  );
  await t.test(
    "Google authorization redirect, state and cancellation",
    async () => {
      const result = await request("/api/auth/sign-in/social", {
        provider: "google",
      });
      assert.equal(result.status, 200);
      const redirect = new URL((await result.json()).url);
      assert.equal(redirect.hostname, "accounts.google.com");
      assert.ok(redirect.searchParams.get("state"));
      assert.equal(
        redirect.searchParams.get("redirect_uri"),
        url + "/api/auth/callback/google",
      );
      const cancelled = new URL(url + "/api/auth/callback/google");
      cancelled.searchParams.set("state", redirect.searchParams.get("state"));
      cancelled.searchParams.set("error", "access_denied");
      const response = await fetch(cancelled, {
        headers: { cookie: cookie() },
        redirect: "manual",
      });
      assert.ok([302, 303, 307].includes(response.status));
    },
  );
  await t.test("Google membership waits for the confirmed profile and issues one session", async()=>{
    jar.clear();
    const start=await request("/api/auth/sign-in/social",{provider:"google"});
    const state=new URL((await start.json()).url).searchParams.get("state");
    const callback=await fetch(url+"/api/auth/callback/google?code=fixture&state="+encodeURIComponent(state),{headers:{cookie:cookie()},redirect:"manual"});
    remember(callback);
    assert.match(callback.headers.get("location") || "", /club_profile_required/);
    assert.ok(jar.get("ec-google-profile"),"Expected a pending enrollment cookie");
    assert.equal(await db.collection("user").countDocuments({email:"google@example.test"}),0);
    // One editable name field (no confirmation) plus the rest of the profile.
    const details={name:"Edited Google Name",phone:"9999999999",college:"NIT Silchar",department:"Electrical",year:"Sophomore"};
    assert.equal((await request("/api/auth/complete-profile",details)).status,400,"Year must be one of the listed options");
    details.year="3rd year";
    assert.equal((await request("/api/auth/complete-profile",{...details,college:""})).status,400,"College is required");
    const enrollment=cookie();
    assert.equal((await request("/api/auth/complete-profile",details)).status,200);
    assert.equal((await request("/api/auth/complete-profile",details,{cookie:enrollment})).status,401);
    const user=await db.collection("user").findOne({email:"google@example.test"});
    assert.equal(user.phone,"+919999999999");assert.equal(user.name,details.name);
    assert.equal(user.college,"NIT Silchar");assert.equal(user.department,"Electrical");assert.equal(user.year,"3rd year");
    const emailUser=await db.collection("user").findOne({email});
    assert.match(emailUser.userCode,/^EC\d{2}-U\d{5}$/,"Email sign-up issues a User ID");
    assert.match(user.userCode,/^EC\d{2}-U\d{5}$/,"Google sign-up issues a User ID");
    assert.notEqual(user.userCode,emailUser.userCode);
    assert.equal(emailUser.college,"IIT Guwahati");assert.equal(emailUser.department,"Electronics and Communication");
    assert.equal(await db.collection("account").countDocuments({userId:user._id,providerId:"google"}),1);
    const account=await fetch(url+"/account",{headers:{cookie:cookie()},redirect:"manual"});
    assert.equal(account.status,200);
  });
  const shared={};
  await t.test("private queries, administrator replies and the published notice board",async()=>{
    const question={subject:"Test bench hours",message:"When can I use the test bench?",email:"forged@example.test",phone:"00000000",reply:"ignored"};
    assert.equal((await request("/api/queries",question,{cookie:""})).status,401);
    assert.equal((await request("/api/queries",question)).status,201);
    const record=await db.collection("member_queries").findOne({subject:question.subject});
    assert.equal(record.email,"google@example.test");assert.equal(record.phone,"+919999999999");assert.equal(record.reply,undefined);
    const memberCookie=cookie();
    jar.clear();
    assert.equal((await login(nextPassword)).status,200);
    const adminCookie=cookie();
    const otherInbox=await fetch(url+"/queries",{headers:{cookie:adminCookie}});
    assert.ok(!(await otherInbox.text()).includes(question.message));

    // The admin panel is part of the site: guests sign in, non-admins get a 404, writes check the role.
    const adminUrl=url+"/admin";
    const guestAdmin=await fetch(adminUrl,{redirect:"manual"});
    assert.ok([303,307,308].includes(guestAdmin.status));
    assert.match(guestAdmin.headers.get("location")||"",/\/login\?next=%2Fadmin/);
    assert.equal((await fetch(adminUrl,{headers:{cookie:memberCookie}})).status,404,"Non-admins see a 404");
    const admin=(route,body,as=adminCookie,extra={})=>request("/api/admin/"+route,body,{cookie:as,...extra});
    const reply="The bench is open on Friday.";
    assert.equal((await admin("queries/"+record._id,{reply},memberCookie)).status,403);
    assert.equal((await admin("queries/"+record._id,{reply},adminCookie)).status,403,"Role is required before promotion");
    await db.collection("user").updateOne({email},{$set:{role:"admin"}});
    for(const page of ["","/events","/events/new","/registrations","/queries","/announcements","/members"])
      assert.equal((await fetch(adminUrl+page,{headers:{cookie:adminCookie}})).status,200,"Admin page "+page);
    assert.equal((await admin("queries/"+record._id,{reply},adminCookie,{origin:"https://elsewhere.example"})).status,403,"Cross-site writes are refused");
    assert.equal((await admin("queries/not-an-id",{reply})).status,404);
    assert.equal((await admin("queries/"+record._id,{reply,email:"replaced@example.test"})).status,200);
    const answered=await db.collection("member_queries").findOne({_id:record._id});
    assert.equal(answered.reply,reply);assert.equal(answered.email,record.email);assert.ok(answered.repliedAt);
    assert.ok((await(await fetch(url+"/queries",{headers:{cookie:memberCookie}})).text()).includes(reply));
    assert.ok((await(await fetch(adminUrl+"/queries?show=answered",{headers:{cookie:adminCookie}})).text()).includes(question.subject));
    // At most three live queries per member; deleting one (answered or not) frees a slot.
    const ask=(subject,as=memberCookie)=>request("/api/queries",{subject,message:"A question."},{cookie:as});
    assert.equal((await ask("Second question")).status,201);
    assert.equal((await ask("Third question")).status,201);
    const fourth=await ask("Fourth question");
    assert.equal(fourth.status,409);assert.match((await fourth.json()).error,/up to 3 queries/);
    const second=await db.collection("member_queries").findOne({subject:"Second question"});
    const remove=(id,as)=>request("/api/queries/"+id,{intent:"delete"},{cookie:as});
    assert.equal((await remove(second._id,adminCookie)).status,404,"Members can't delete someone else's query");
    assert.equal((await remove(record._id,memberCookie)).status,200,"An answered query can be deleted");
    assert.equal(await db.collection("member_queries").countDocuments({_id:record._id}),0);
    assert.equal((await ask("Fourth question")).status,201,"Deleting frees a slot");
    assert.equal(await db.collection("member_queries").countDocuments({email:"google@example.test"}),3);
    const slots=(await db.collection("member_queries").find({email:"google@example.test"}).toArray()).map((q)=>q.slot).sort();
    assert.deepEqual(slots,[0,1,2]);
    assert.ok((await(await fetch(url+"/queries",{headers:{cookie:memberCookie}})).text()).includes("Delete one of them"));

    const title="Workshop room update", message="Meet in the electronics lab.";
    assert.equal((await admin("announcements",{title,message:"",published:false})).status,400);
    const draft=await admin("announcements",{title,message,published:false});
    assert.equal(draft.status,201);
    const notice=await db.collection("announcements").findOne({title});
    assert.ok(notice);assert.equal(notice.published,false);assert.ok(!(await(await fetch(url)).text()).includes(title));
    assert.ok(!(await(await fetch(url+"/announcements")).text()).includes(title),"Drafts stay off the announcements page");
    const publish=await admin("announcements/"+notice._id,{title,message,published:true});
    assert.equal(publish.status,200);assert.ok((await(await fetch(url)).text()).includes(title));
    // The home page shows a short preview with "Read more"; /announcements shows the whole message.
    const longTitle="Lab hours for the semester", ending="Bring your own soldering kit if you have one.";
    const longMessage="The electronics lab is open every weekday evening for members working on club projects. ".repeat(3)+ending;
    const posted=await admin("announcements",{title:longTitle,message:longMessage,published:true});
    assert.equal(posted.status,201);
    const longId=String((await db.collection("announcements").findOne({title:longTitle}))._id);
    const home=await(await fetch(url)).text();
    assert.ok(home.includes(longTitle)&&!home.includes(ending),"The home page shows only the start of a long announcement");
    assert.ok(home.includes(`href="/announcements#a-${longId}"`)&&home.includes("Read more"),"…with a link to the full text");
    const board=await fetch(url+"/announcements");
    assert.equal(board.status,200);
    const boardHtml=await board.text();
    assert.ok(boardHtml.includes(`id="a-${longId}"`)&&boardHtml.includes(ending)&&boardHtml.includes(message),"The page shows every announcement in full");
    await db.collection("announcements").deleteOne({title:longTitle});

    const self=await db.collection("user").findOne({email});
    const member=await db.collection("user").findOne({email:"google@example.test"});
    assert.equal((await admin("members/"+self._id,{role:"member"})).status,409,"Admins cannot remove their own access");
    assert.equal((await admin("members/"+member._id,{role:"owner"})).status,400);
    assert.equal((await admin("members/"+member._id,{role:"admin"})).status,200);
    assert.equal((await db.collection("user").findOne({_id:member._id})).role,"admin");
    assert.equal((await admin("members/"+member._id,{role:"member"})).status,200);
    assert.equal((await db.collection("user").findOne({_id:member._id})).role,"member");
    Object.assign(shared,{adminUrl,admin,memberCookie,adminCookie});
  });
  await t.test("event registration, seat limits and the administrator export",async()=>{
    const {adminUrl,admin,memberCookie,adminCookie}=shared;
    const register=(slug,intent,as,details={})=>request("/api/events/"+slug+"/registration",{intent,...details},{cookie:as});
    const slug="soldering-lab", name="Soldering lab night", group="https://chat.whatsapp.com/SolderLab42";
    const fields={slug,name,summary:"Practise through-hole soldering.",registrationStatus:"open",published:true,capacity:"1",minTeam:"1",maxTeam:"1",
      whatsappLink:group,startsAt:"2026-12-05T18:30",registeredCount:"40"};
    assert.equal((await admin("events",{...fields,minTeam:""})).status,400,"Minimum team members is required");
    assert.equal((await admin("events",{...fields,minTeam:"3",maxTeam:"2"})).status,400,"Maximum can't be below minimum");
    assert.equal((await admin("events",{...fields,whatsappLink:"https://example.com/group"})).status,400,"Only WhatsApp invite links");
    const shareLink={...fields,slug:"share-link-check",whatsappLink:"https://chat.whatsapp.com/Kx9Lm2Pq7Rs?mode=ems_copy_t"};
    assert.equal((await admin("events",shareLink)).status,201,"Invite links with ?mode=… are accepted");
    assert.equal((await db.collection("events").findOne({slug:"share-link-check"})).whatsappLink,shareLink.whatsappLink);
    await db.collection("events").deleteOne({slug:"share-link-check"});
    assert.equal((await admin("events",{...fields,slug:"Bad Slug!"})).status,400);
    assert.equal((await admin("events",{...fields,capacity:"0"})).status,400);
    assert.equal((await admin("events",fields,memberCookie)).status,403);
    const created=await admin("events",fields);
    assert.equal(created.status,201);
    const event=await db.collection("events").findOne({slug});
    assert.ok(event);assert.equal(event.registeredCount,0,"Admin payload must not set the seat counter");
    assert.equal(event.startsAt.toISOString(),"2026-12-05T13:00:00.000Z","Start time is read as IST");
    assert.equal(String((await created.json()).id),String(event._id));
    assert.equal((await admin("events",fields)).status,409,"Slugs are unique");
    assert.equal((await fetch(adminUrl+"/events/"+event._id,{headers:{cookie:adminCookie}})).status,200);
    const renamed=await admin("events/"+event._id,{...fields,venue:"Electronics lab",registeredCount:"99"});
    assert.equal(renamed.status,200);
    const afterEdit=await db.collection("events").findOne({_id:event._id});
    assert.equal(afterEdit.venue,"Electronics lab");assert.equal(afterEdit.registeredCount,0);
    await admin("events/"+event._id,{...fields,venue:""});
    assert.equal((await db.collection("events").findOne({_id:event._id})).venue,undefined,"Cleared optional fields are removed");
    assert.ok((await(await fetch(url+"/events")).text()).includes(name));
    const page=await fetch(url+"/events/"+slug,{headers:{cookie:memberCookie}});
    assert.equal(page.status,200);assert.ok((await page.text()).includes("Register now"));
    assert.equal((await fetch(url+"/events/not-an-event")).status,404);

    assert.equal((await register(slug,"register","")).status,401);
    const extra={name:"Extra",email:"extra@example.test",phone:"9000000000",college:"IITG",department:"EEE",year:"1st year"};
    assert.equal((await register(slug,"register",memberCookie,{members:[extra]})).status,400,"A solo event takes no teammates");
    const first=await register(slug,"register",memberCookie);
    assert.equal(first.status,200);
    const firstBody=await first.json();
    const leaderCode=(await db.collection("user").findOne({email:"google@example.test"})).userCode;
    assert.equal(firstBody.status,"registered");assert.equal(firstBody.whatsappLink,group);
    assert.match(firstBody.team.teamCode,/^EC\d{2}-T\d{4}$/);
    assert.equal(firstBody.team.participants[0].participantId,leaderCode,"The leader's Participant ID is their User ID");
    // Registration confirmation emails are paused, so nothing should be mailed.
    await delay(300);
    assert.ok(!inbox.some((m)=>m.source.includes("Soldering lab night")),"Registration emails are paused");
    assert.ok((await(await fetch(url+"/events/"+slug+"/register",{headers:{cookie:memberCookie}})).text()).includes(group),"WhatsApp link shows after registering");
    assert.equal((await register(slug,"register",memberCookie)).status,200,"Registering twice is idempotent");
    assert.equal(await db.collection("event_registrations").countDocuments({event:event._id,status:"registered"}),1);
    assert.equal((await db.collection("events").findOne({slug})).registeredCount,1);
    const full=await register(slug,"register",adminCookie);
    assert.equal(full.status,409);assert.match((await full.json()).error,/full/);
    assert.ok((await(await fetch(url+"/account",{headers:{cookie:memberCookie}})).text()).includes(name));

    assert.equal((await register(slug,"cancel",memberCookie)).status,200);
    assert.equal((await db.collection("events").findOne({slug})).registeredCount,0);
    assert.equal((await register(slug,"register",adminCookie)).status,200);
    await db.collection("event_registrations").updateOne({event:event._id,status:"registered"},{$set:{name:"=HYPERLINK(\"x\")"}});

    const csv=await fetch(adminUrl+"/export/registrations.csv?event="+event._id,{headers:{cookie:adminCookie}});
    assert.equal(csv.status,200);assert.match(csv.headers.get("content-type"),/^text\/csv/);
    const sheet=await csv.text();
    assert.ok(sheet.includes(email)&&sheet.includes(name));
    assert.ok(sheet.includes("\"'=HYPERLINK(\"\"x\"\")\""),"Formula-like cells are exported as text");
    assert.ok(!sheet.includes("google@example.test"),"Cancelled registrations are excluded by default");
    assert.equal((await fetch(adminUrl+"/export/registrations.csv",{headers:{cookie:memberCookie}})).status,403);
    assert.equal((await fetch(adminUrl+"/export/registrations.csv?event=nope",{headers:{cookie:adminCookie}})).status,400);
    const listing=await(await fetch(adminUrl+"/registrations?event="+event._id,{headers:{cookie:adminCookie}})).text();
    assert.ok(listing.includes(email)&&!listing.includes("google@example.test"));
    assert.ok((await(await fetch(adminUrl+"/registrations?status=all",{headers:{cookie:adminCookie}})).text()).includes("google@example.test"));

    await db.collection("events").updateOne({slug},{$set:{registrationStatus:"closed"}});
    assert.equal((await register(slug,"cancel",adminCookie)).status,409);
    await db.collection("events").updateOne({slug},{$set:{published:false}});
    assert.equal((await register(slug,"register",memberCookie)).status,404);
    assert.equal((await fetch(url+"/events/"+slug)).status,404);
  });
  await t.test("events come only from the database; the team form requires sign-in",async()=>{
    const {adminUrl,memberCookie,adminCookie}=shared;
    // Events, including Embedded 101, come only from the database: nothing is seeded or hardcoded.
    assert.equal(await db.collection("events").countDocuments({slug:"embedded-101"}),0,"Embedded 101 is not seeded");
    assert.equal((await fetch(url+"/events/embedded-101")).status,404);
    const {admin}=shared;
    assert.equal((await admin("events",{slug:"embedded-101",name:"Embedded 101",summary:"A free online course and competition.",
      minTeam:"3",maxTeam:"3",registrationStatus:"open",published:true,featured:true,
      image:"https://res.cloudinary.com/club-demo/image/upload/v1/events/e101.jpg"})).status,201);
    const seeded=await db.collection("events").findOne({slug:"embedded-101"});
    assert.equal(seeded.minTeam,3);assert.equal(seeded.featured,true);
    const home=await(await fetch(url)).text();
    assert.ok(home.includes("Register for Embedded 101")&&home.includes("/events/embedded-101/register"),"Home page features the event from the database");
    assert.ok(home.includes("events/e101.jpg"),"Featured card uses the Cloudinary poster");
    const eventPage=await(await fetch(url+"/events/embedded-101")).text();
    assert.ok(eventPage.includes("Teams of 3")&&eventPage.includes("A free online course"));
    // Featuring another event moves the featured slot.
    const other=await db.collection("events").findOne({slug:"soldering-lab"});
    await admin("events/"+other._id,{slug:"soldering-lab",name:"Soldering lab night",summary:"Practise.",minTeam:"1",registrationStatus:"open",published:true,featured:true});
    assert.equal((await db.collection("events").findOne({slug:"embedded-101"})).featured,false);
    await admin("events/"+seeded._id,{slug:"embedded-101",name:"Embedded 101",summary:"A free online course and competition.",minTeam:"3",maxTeam:"3",registrationStatus:"open",published:true,featured:true});
    assert.equal((await db.collection("events").findOne({slug:"soldering-lab"})).featured,false);
    const form="/events/embedded-101/register";
    const guest=await fetch(url+form,{redirect:"manual"});
    assert.ok([303,307,308].includes(guest.status));
    assert.match(guest.headers.get("location")||"",/\/login\?next=%2Fevents%2Fembedded-101%2Fregister/);
    const login=await fetch(url+"/login?next="+encodeURIComponent(form));
    assert.ok((await login.text()).includes(form),"Sign-in returns to the form");
    const page=await fetch(url+form,{headers:{cookie:memberCookie}});
    const formHtml=await page.text();
    assert.equal(page.status,200);assert.ok(formHtml.includes("Teammate 2")&&!formHtml.includes("Teammate 3"),"Rows start at the minimum");

    const send=(as,details)=>request("/api/events/embedded-101/registration",{intent:"register",...details},{cookie:as});
    const mate=(name,mail)=>({name,email:mail,phone:"9123456780",college:"IIT Guwahati",department:"ECE",year:"2nd year"});
    const ria=mate("Ria Das","ria@example.test"), kabir=mate("Kabir Paul","kabir@example.test");
    const team={teamName:"Bit Bangers",members:[ria,kabir]};
    assert.equal((await send(memberCookie,{teamName:"Bit Bangers"})).status,400,"Team events need teammates");
    assert.equal((await send(memberCookie,{...team,members:[ria]})).status,400,"Below the minimum");
    assert.equal((await send(memberCookie,{...team,members:[ria,kabir,mate("Third","third@example.test")]})).status,400,"Above the maximum");
    assert.equal((await send(memberCookie,{...team,members:[ria,{...kabir,department:""}]})).status,400,"Every teammate needs a department");
    const dup=await send(memberCookie,{...team,members:[ria,mate("Me","google@example.test")]});
    assert.equal(dup.status,400);assert.match((await dup.json()).error,/different email/);
    const twins=await send(memberCookie,{...team,members:[ria,{...kabir,email:"RIA@Example.test"}]});
    assert.equal(twins.status,400,"Two teammates can't share an email, whatever the capitalisation");assert.match((await twins.json()).error,/different email/);
    const ok=await send(memberCookie,team);
    assert.equal(ok.status,200);
    const okBody=await ok.json();
    assert.equal(okBody.status,"registered");
    const [leader,p1,p2]=okBody.team.participants;
    assert.equal(leader.role,"Leader");assert.match(p1.participantId,/^EC\d{2}-P\d{5}$/);assert.match(p2.participantId,/^EC\d{2}-P\d{5}$/);
    assert.notEqual(p1.participantId,p2.participantId);
    // Edits keep the Team ID and existing Participant IDs; a new teammate gets a new ID; no second email.
    const nia=mate("Nia Bose","nia@example.test");
    const edited=await send(memberCookie,{teamName:"Bit Bangers 2",members:[ria,nia]});
    const editedBody=await edited.json();
    assert.equal(editedBody.status,"updated");assert.equal(editedBody.team.teamCode,okBody.team.teamCode);
    assert.equal(editedBody.team.participants[1].participantId,p1.participantId);
    assert.notEqual(editedBody.team.participants[2].participantId,p2.participantId);
    const saved=await db.collection("event_registrations").findOne({event:seeded._id});
    assert.equal(saved.teamName,"Bit Bangers 2");assert.equal(saved.members.length,2);assert.equal(saved.members[1].email,"nia@example.test");
    assert.equal(saved.college,"NIT Silchar","The leader's profile is copied onto the registration");
    await delay(300);
    assert.equal(inbox.filter((m)=>m.email==="google@example.test"&&m.source.includes("Embedded 101")).length,0,"Registration emails are paused");
    assert.equal((await db.collection("events").findOne({_id:seeded._id})).registeredCount,1,"Editing keeps one seat");
    assert.ok((await(await fetch(url+"/account",{headers:{cookie:memberCookie}})).text()).includes("Bit Bangers 2"));
    const sheet=await(await fetch(adminUrl+"/export/registrations.csv?event="+seeded._id,{headers:{cookie:adminCookie}})).text();
    const lines=sheet.trim().split("\r\n");
    assert.ok(lines[0].includes('"Team ID","Team name","Role","Participant ID"'));
    assert.equal(lines.length,4,"One CSV row per participant");
    assert.ok(sheet.includes(p1.participantId)&&sheet.includes("nia@example.test")&&sheet.includes(okBody.team.teamCode)&&sheet.includes('"Leader"'));

    // One person, one team per event (leader or teammate), regardless of capitalisation.
    const zed=mate("Zed Roy","zed@example.test"), yan=mate("Yan Li","yan@example.test");
    const adminTeam=(members)=>send(adminCookie,{teamName:"Ohm Squad",members});
    const takenMate=await adminTeam([{...ria,email:"RIA@example.test"},zed]);
    assert.equal(takenMate.status,409);assert.match((await takenMate.json()).error,/ria@example\.test is already in another team/);
    const takenLeader=await adminTeam([mate("Their leader","google@example.test"),zed]);
    assert.equal(takenLeader.status,409,"Another team's leader can't be added as a teammate");
    assert.equal((await adminTeam([zed,yan])).status,200);
    const addOtherLeader=await send(memberCookie,{teamName:"Bit Bangers 2",members:[ria,mate("Admin","member@example.test")]});
    assert.equal(addOtherLeader.status,409,"A leader of another team can't be added as a teammate");
    // Once the other team is cancelled, its people are free; then their old leader can't start a team while listed elsewhere.
    assert.equal((await request("/api/events/embedded-101/registration",{intent:"cancel"},{cookie:adminCookie})).status,200);
    assert.equal((await send(memberCookie,{teamName:"Bit Bangers 2",members:[ria,mate("Admin","member@example.test")]})).status,200);
    const alreadyIn=await adminTeam([zed,yan]);
    assert.equal(alreadyIn.status,409);assert.match((await alreadyIn.json()).error,/You’re already in another team/);
    const stored=await db.collection("event_registrations").findOne({event:seeded._id,status:"registered"});
    assert.deepEqual(stored.participantEmails,["google@example.test","ria@example.test","member@example.test"]);
    const guard=(await db.collection("event_registrations").indexes()).find((i)=>i.name==="one_team_per_person");
    assert.ok(guard?.unique,"A unique index backs the rule for simultaneous submissions");
    await assert.rejects(db.collection("event_registrations").insertOne({event:seeded._id,user:new ObjectId(),status:"registered",participantEmails:["ria@example.test"]}),/duplicate key/);
  });
  await t.test("each team keeps the WhatsApp group it registered with",async()=>{
    const {admin,memberCookie,adminCookie}=shared;
    const g1="https://chat.whatsapp.com/GroupOne111",g2="https://chat.whatsapp.com/GroupTwo222",g3="https://chat.whatsapp.com/GroupThree333";
    const slug="group-switch";
    const fields={slug,name:"Group switch meetup",summary:"Testing groups.",minTeam:"1",maxTeam:"1",registrationStatus:"open",published:true};
    assert.equal((await admin("events",{...fields,whatsappLink:g1})).status,201);
    const event=await db.collection("events").findOne({slug});
    const regs=db.collection("event_registrations");
    const join=(as)=>request("/api/events/"+slug+"/registration",{intent:"register"},{cookie:as});
    const page=async(as)=>(await fetch(url+"/events/"+slug+"/register",{headers:{cookie:as}})).text();
    const first=await join(memberCookie);
    assert.equal(first.status,200);assert.equal((await first.json()).whatsappLink,g1);
    assert.equal((await regs.findOne({event:event._id,email:"google@example.test"})).whatsappLink,g1,"The group is saved with the registration");
    // Switching to group 2: the registered team keeps group 1, a new team gets group 2.
    assert.equal((await admin("events/"+event._id,{...fields,whatsappLink:g2})).status,200);
    const html=await page(memberCookie);
    assert.ok(html.includes(g1)&&!html.includes(g2),"Registered teams keep their group");
    const eventPage=await(await fetch(url+"/events/"+slug,{headers:{cookie:memberCookie}})).text();
    assert.ok(eventPage.includes(g1)&&!eventPage.includes(g2),"The event page shows their group too");
    const second=await join(adminCookie);
    assert.equal((await second.json()).whatsappLink,g2);
    assert.ok((await page(adminCookie)).includes(g2));
    assert.equal((await(await join(memberCookie)).json()).whatsappLink,g1,"Editing keeps the original group");
    // Registrations saved before this feature have no group: they show the current link, and switching
    // the link writes the outgoing one onto them.
    await regs.updateMany({event:event._id},{$unset:{whatsappLink:""}});
    assert.ok((await page(memberCookie)).includes(g2),"Without a saved group, the event's current link shows");
    assert.equal((await admin("events/"+event._id,{...fields,whatsappLink:g3})).status,200);
    assert.equal(await regs.countDocuments({event:event._id,whatsappLink:g2}),2,"Switching keeps unsaved teams on the outgoing group");
    for (const as of [memberCookie,adminCookie]) assert.equal((await request("/api/events/"+slug+"/registration",{intent:"cancel"},{cookie:as})).status,200);
  });
  await t.test("team and projects come from the database with Cloudinary images",async()=>{
    const {admin,memberCookie}=shared;
    assert.equal(await db.collection("team_members").countDocuments(),11,"The 2026–27 heads are seeded once");
    assert.equal(await db.collection("projects").countDocuments(),6,"The brochure projects are seeded");
    assert.equal(await db.collection("projects").countDocuments({slug:{$in:["signal-display","battery-monitor","desktop-plotter"]}}),0,"Demo projects are gone");
    const team=await(await fetch(url+"/team")).text();
    assert.ok(team.includes("Mourya")&&team.includes("Signal Processing Head")&&team.includes("Princy"));
    assert.ok((await(await fetch(url+"/projects")).text()).includes("Synaptron"));
    const lena=await fetch(url+"/projects/lena");
    assert.equal(lena.status,200);
    const lenaPage=await lena.text();assert.ok(lenaPage.includes("PHOTO COMING SOON")&&lenaPage.includes("Result: live, artifact-free"));

    const photo="https://res.cloudinary.com/club-demo/image/upload/v1712345678/team/rhea.jpg";
    const person={name:"Rhea",role:"Robotics Head",bio:"Builds things that move.",image:photo,order:"20",published:true,tenure:"2026–27"};
    assert.equal((await admin("team",person,memberCookie)).status,403);
    assert.equal((await admin("team",{...person,image:"https://example.com/rhea.jpg"})).status,400,"Only Cloudinary URLs are accepted");
    const added=await admin("team",person);
    assert.equal(added.status,201);
    const id=(await added.json()).id;
    const withPhoto=await(await fetch(url+"/team")).text();
    assert.ok(withPhoto.includes("https://res.cloudinary.com/club-demo/image/upload/c_fill,g_face,w_160,h_160,f_auto,q_auto/v1712345678/team/rhea.jpg"));
    assert.equal((await admin("team/"+id,{...person,image:"",published:false})).status,200);
    const hidden=await db.collection("team_members").findOne({name:"Rhea"});
    assert.equal(hidden.image,undefined);assert.equal(hidden.published,false);
    assert.ok(!(await(await fetch(url+"/team")).text()).includes("Robotics Head"));
    assert.equal((await admin("team/"+id,{intent:"delete"})).status,200);
    assert.equal(await db.collection("team_members").countDocuments({name:"Rhea"}),0);

    const project={slug:"line-follower",title:"Line follower",description:"A robot that tracks a black line.",category:"ROBOTICS",
      image:"https://res.cloudinary.com/club-demo/image/upload/v1/projects/line.png",order:"5",published:true};
    const made=await admin("projects",project);
    assert.equal(made.status,201);
    assert.equal((await admin("projects",project)).status,409,"Project slugs are unique");
    const projectId=(await db.collection("projects").findOne({slug:"line-follower"}))._id;
    assert.equal((await admin("projects/"+projectId,{...project,github:"https://gitlab.com/club/line"})).status,400,"Only GitHub links");
    assert.equal((await admin("projects/"+projectId,{...project,github:"https://github.com/club/line-follower"})).status,200);
    assert.ok((await(await fetch(url+"/projects")).text()).includes("https://github.com/club/line-follower"),"Card links to GitHub");
    const page=await fetch(url+"/projects/line-follower");
    assert.equal(page.status,200);assert.ok((await page.text()).includes("c_fill,g_auto,w_720,h_478"));
    assert.equal((await admin("projects/"+(await made.json()).id,{intent:"delete"})).status,200);
    assert.equal((await fetch(url+"/projects/line-follower")).status,404);
    const group="https://res.cloudinary.com/club-demo/image/upload/v1/team/group.jpg";
    assert.equal((await admin("settings/team",{groupPhoto:group,groupCaption:"Heads 2026–27"},memberCookie)).status,403);
    assert.equal((await admin("settings/team",{groupPhoto:"https://example.com/group.jpg"})).status,400);
    assert.equal((await admin("settings/team",{groupPhoto:group,groupCaption:"Heads 2026–27"})).status,200);
    const withGroup=await(await fetch(url+"/team")).text();
    assert.ok(withGroup.includes("c_limit,w_1600,h_900,f_auto,q_auto/v1/team/group.jpg")&&withGroup.includes("Heads 2026–27"));
    assert.equal((await admin("settings/team",{groupPhoto:"",groupCaption:""})).status,200);
    assert.equal((await db.collection("site_settings").findOne({_id:"team"})).groupPhoto,undefined);
    assert.ok(!(await(await fetch(url+"/team")).text()).includes("group-photo"),"Clearing the URL hides the photo");
    for(const p of ["/team","/projects"])
      assert.equal((await fetch(url+"/admin"+p,{headers:{cookie:shared.adminCookie}})).status,200);
  });
  await t.test("members can delete their account with their teams and queries",async()=>{
    const {memberCookie,adminCookie}=shared;
    const del=(confirm,as,extra={})=>request("/api/account/delete",{confirm},{cookie:as,...extra});
    assert.equal((await del(email,adminCookie)).status,409,"The only administrator can't delete their account");
    const doomed=await db.collection("user").findOne({email:"google@example.test"});
    const e101=await db.collection("events").findOne({slug:"embedded-101"});
    const seatsBefore=e101.registeredCount;
    assert.ok(await db.collection("event_registrations").countDocuments({user:doomed._id})>0);
    assert.ok(await db.collection("member_queries").countDocuments({userId:doomed._id})>0);
    assert.equal((await del("someone@example.test",memberCookie)).status,400,"Confirmation must match the account email");
    assert.equal((await del("google@example.test",memberCookie,{origin:"https://elsewhere.example"})).status,403);
    const gone=await del("GOOGLE@example.test",memberCookie);
    assert.equal(gone.status,200);
    assert.ok(gone.headers.getSetCookie().some((c)=>/session_token=;/.test(c)),"The session cookie is cleared");
    assert.equal(await db.collection("user").countDocuments({_id:doomed._id}),0);
    assert.equal(await db.collection("account").countDocuments({userId:doomed._id}),0);
    assert.equal(await db.collection("session").countDocuments({userId:doomed._id}),0);
    assert.equal(await db.collection("event_registrations").countDocuments({user:doomed._id}),0,"Their teams and teammates are deleted");
    assert.equal(await db.collection("member_queries").countDocuments({userId:doomed._id}),0);
    assert.equal((await db.collection("events").findOne({_id:e101._id})).registeredCount,seatsBefore-1,"The team's spot is freed");
    const after=await fetch(url+"/account",{headers:{cookie:memberCookie},redirect:"manual"});
    assert.ok([303,307,308].includes(after.status),"The old sign-in no longer works");
    assert.ok((await(await fetch(url+"/login?deleted=1")).text()).includes("Your account and its data were deleted."));
    // Their former teammate (the admin) is free to lead a team now.
    const mate=(name,mail)=>({name,email:mail,phone:"9123456780",college:"IIT Guwahati",department:"ECE",year:"2nd year"});
    const own=await request("/api/events/embedded-101/registration",{intent:"register",teamName:"Ohm Squad",members:[mate("Zed Roy","zed@example.test"),mate("Yan Li","yan@example.test")]},{cookie:adminCookie});
    assert.equal(own.status,200);
  });
  await t.test("an account made before the new profile fields completes its profile once",async()=>{
    const {adminCookie}=shared;
    // Turn the test account back into a pre-update one: name, email and phone only, no User ID.
    await db.collection("user").updateOne({email},{$unset:{college:1,department:1,year:1,userCode:1}});
    assert.equal((await(await fetch(url+"/",{headers:{cookie:adminCookie}})).status),200,"Public pages work as before");
    const account=await fetch(url+"/account",{headers:{cookie:adminCookie},redirect:"manual"});
    assert.match(account.headers.get("location")||"",/\/complete-profile/,"My account asks for the missing details");
    const queries=await fetch(url+"/queries",{headers:{cookie:adminCookie},redirect:"manual"});
    assert.match(queries.headers.get("location")||"",/\/complete-profile\?next=queries/);
    const form=await fetch(url+"/events/embedded-101/register",{headers:{cookie:adminCookie},redirect:"manual"});
    assert.match(form.headers.get("location")||"",/\/complete-profile\?next=%2Fevents%2Fembedded-101%2Fregister/);
    assert.equal((await request("/api/queries",{subject:"Hi",message:"Hello"},{cookie:adminCookie})).status,403,"Writes wait for a complete profile");
    const page=await(await fetch(url+"/complete-profile",{headers:{cookie:adminCookie}})).text();
    assert.ok(page.includes("Test Member")&&page.includes("+919876543210"),"Existing name and phone are pre-filled");
    assert.equal((await fetch(url+"/admin",{headers:{cookie:adminCookie}})).status,200,"Admins keep panel access meanwhile");
    const saved=await request("/api/profile",{name:"Test Member",phone:"+919876543210",college:"IIT Guwahati",department:"ECE",year:"4th year"},{cookie:adminCookie});
    assert.equal(saved.status,200);
    const updated=await db.collection("user").findOne({email});
    assert.match(updated.userCode,/^EC\d{2}-U\d{5}$/,"A User ID is issued on completing the profile");
    assert.equal(updated.year,"4th year");
    assert.equal((await fetch(url+"/account",{headers:{cookie:adminCookie},redirect:"manual"})).status,200,"Then everything works normally");
    assert.equal((await request("/api/profile",{name:"Test Member",phone:"+919876543210",college:"IIT Guwahati",department:"ECE",year:"4th year"},{cookie:adminCookie})).status,200);
    assert.equal((await db.collection("user").findOne({email})).userCode,updated.userCode,"Saving again keeps the same User ID");
  });
  await t.test("emails fall back to the backup SMTP account when the main one fails",async()=>{
    jar.clear();
    assert.equal((await request("/api/member/request",{...signup,email:"mainok@example.test"})).status,200);
    const normal=await until(()=>inbox.find((m)=>m.email==="mainok@example.test"),"No code email arrived");
    assert.equal(normal.account,"fixture","Normally the main account sends");
    assert.ok(!inbox.some((m)=>m.account==="backup"),"The backup is unused while the main account works");
    smtp.mainDown=true;
    try {
      jar.clear();
      const address="fallback@example.test";
      const asked=await request("/api/member/request",{...signup,email:address});
      assert.equal(asked.status,200);
      const delivered=await until(()=>inbox.find((m)=>m.email===address),"No email arrived through the backup account");
      assert.equal(delivered.account,"backup");assert.match(delivered.code,/^\d{6}$/);
      assert.ok(delivered.source.includes("backup@example.test"),"The backup's own From address is used");
      assert.equal((await verify("register",delivered.code,address)).status,200,"The code from the backup email works");
      assert.equal(await db.collection("user").countDocuments({email:address}),1);
    } finally {
      smtp.mainDown=false;
    }
  });
});
