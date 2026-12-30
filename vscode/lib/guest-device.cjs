"use strict";

const crypto = require("node:crypto");
const path = require("node:path");

const DEVICE_SCHEMA = "aethmere.governance-device.v1";
const DEVICE_FIELDS = ["accessToken", "deviceId", "schema", "scope", "tokenExpiresAt"];
const SERVER = "https://app.aethmere.com";

function validateDevice(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)
    || Object.keys(value).sort().join(",") !== DEVICE_FIELDS.join(",")
    || value.schema !== DEVICE_SCHEMA || value.scope !== "governance"
    || typeof value.accessToken !== "string" || !/^aet_guest_[a-f0-9]{64}$/u.test(value.accessToken)
    || typeof value.deviceId !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/u.test(value.deviceId)
    || typeof value.tokenExpiresAt !== "string" || !Number.isFinite(Date.parse(value.tokenExpiresAt))) {
    throw new Error("Invalid Aethmere governance device authorization.");
  }
  if (Date.parse(value.tokenExpiresAt) <= Date.now()) {
    throw new Error("Aethmere governance device authorization has expired.");
  }
  return {
    ...value,
    server: SERVER,
    accountBinding: crypto.createHash("sha256").update("governance-device:" + value.deviceId).digest("hex"),
  };
}

function deviceFile(directory) {
  return path.join(directory, "governance-device.json");
}

function readDevice(directory, files) {
  if (!files.ensureUnredirectedDirectory(directory)) return null;
  let value;
  try {
    value = JSON.parse(files.readBoundedUtf8FileRecord(deviceFile(directory), 4096).text);
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw new Error("Aethmere governance device file is unsafe or unreadable.", { cause: error });
  }
  return validateDevice(value);
}

function readIdentity({ directory, files, loadAccount }) {
  const guest = readDevice(directory, files);
  if (guest) return guest;
  // Preserve pre-existing account-bound receipts when upgrading a connected installation.
  return loadAccount();
}

async function connect(options) {
  const current = readIdentity(options);
  if (current) return current;
  const grant = await options.enroll();
  validateDevice(grant);
  // The first writer wins across the CLI, Studio and VS Code. A concurrent
  // process must re-read the published credential before sending any event.
  options.files.publishImmutableJson(deviceFile(options.directory), grant);
  return readDevice(options.directory, options.files);
}

module.exports = { connect, readIdentity, readDevice };
