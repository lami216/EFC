import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { jsPDF } from 'jspdf';

const receipts = readFileSync(new URL('../assets/production-receipts-v13.js', import.meta.url), 'utf8');
const foundation = readFileSync(new URL('../assets/production-foundation-v13.js', import.meta.url), 'utf8');
const westernDigitsSource = foundation.match(/^const westernDigits=.*$/m)?.[0];
assert(westernDigitsSource);
const westernDigitsV3 = vm.runInNewContext(westernDigitsSource + '\nwesternDigits');

const namespace = 'urn:efc:attendance:registration:v1#';
const branch = 'تفرغ زينة';
const course = 'المعلوماتية السريعة';
const name = 'سلمى بنت أحمد';
const students = [];
const alerts = [];
const exports = [];
let stage;
const window = {
  EFC_FOUNDATION_V13: { ready: true },
  EFC_COURSE_HISTORY_V76: {
    original(student) {
      return students.find(item => item.id === student.courseRenewalV75?.originalStudentId);
    },
  },
  html2canvas: async () => ({
    width: 1040,
    height: 660,
    toDataURL: () => window.EFC_RECEIPT_LOGO_DATA_URI,
  }),
  jspdf: { jsPDF },
  __TAURI__: {
    core: {
      async invoke(command, { fileName, dataBase64 }) {
        assert.equal(command, 'save_receipt_pdf');
        exports.push({ fileName, bytes: Buffer.from(dataBase64, 'base64'), html: stage.innerHTML });
        return fileName;
      },
    },
  },
};
const paper = { querySelectorAll: () => [], ownerDocument: {} };
const context = vm.createContext({
  window, students, westernDigitsV3, TextEncoder, btoa, console,
  spec: () => ({ name: course }),
  branchName: () => branch,
  deviceTodayV3: () => '2026-12-15',
  fmtDateV3: date => date,
  moneyV3: value => String(value),
  methods: ['Bankily'],
  alert: value => alerts.push(value),
  document: {
    createElement: () => ({ style: {}, querySelector: () => paper, remove() {} }),
    head: { appendChild() {} },
    body: { appendChild(element) { stage = element; } },
  },
});
vm.runInContext(receipts, context, { filename: 'production-receipts-v13.js' });

const registration = {
  id: 'student-07',
  recordCode: 'enrollment-07',
  name,
  phone: '00047007',
  branch: 'center-tevragh',
  specialty: 'course-computing',
  reg: 7,
  start: '2026-12-15',
  end: '2027-01-04',
  required: 200,
  snapshot: { courseType: 'quick', billing: 'one_time', durationValue: 20, durationUnit: 'day' },
  registrationPaymentCode: 'original-payment',
  payments: [
    ['2026-12-13', 15, 'Bankily', '16:00', null, 'دفعة لاحقة مؤرخة سابقًا', 'another-payment', null, 34],
    ['2026-12-14', 50, 'Bankily', '16:00', null, 'دفعة التسجيل', 'original-payment', null, 21],
  ],
  schedule: {
    specialtyId: 'course-computing',
    // Prefer the selected course's snapshot to stale flat days or other courses.
    days: [{ key: 'monday', selected: true, time: '08:00' }],
    courses: [
      { specialtyId: 'other', days: [{ key: 'friday', selected: true, time: '10:00' }] },
      {
        specialtyId: 'course-computing',
        days: [
          { key: 'tuesday', selected: true, time: '16:00' },
          { key: 'wednesday', selected: false, time: '14:00' },
          { key: 'thursday', selected: true, time: '18:00' },
        ],
      },
    ],
  },
};
students.push(registration);

async function exportModel(model) {
  const previous = exports.length;
  const pdfPath = await window.EFC_SAVE_RECEIPT_PDF(model);
  assert.equal(exports.length, previous + 1, alerts.at(-1));
  const result = exports.at(-1);
  assert.equal(pdfPath, result.fileName);
  assert.equal(result.bytes.subarray(0, 5).toString('ascii'), '%PDF-');
  assert(!result.html.includes('EFCATT1.'), 'payload must live in XMP, outside the visual receipt');
  return result;
}

function readMetadata(bytes) {
  const pdf = bytes.toString('latin1');
  const stream = /(\d+) 0 obj\s*<<\s*\/Type \/Metadata \/Subtype \/XML \/Length (\d+) >>\r?\nstream\r?\n([\s\S]*?)\r?\nendstream/.exec(pdf);
  assert(stream, 'registration PDF contains an uncompressed XML metadata stream');
  const [, objectId, length, xml] = stream;
  assert.equal(Number(length), xml.length);
  assert(pdf.includes('/Metadata ' + objectId + ' 0 R'), 'PDF catalog points to its metadata stream');
  assert(xml.includes('xmlns:jspdf="' + namespace + '"'));
  const payload = /<jspdf:metadata>EFCATT1\.([A-Za-z0-9_-]+)<\/jspdf:metadata>/.exec(xml)?.[1];
  assert(payload, 'the importer can decode the versioned Base64URL payload');
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
}

const before = JSON.stringify(registration);
const registrationModel = window.receiptModelV4(registration, 1);
registrationModel.receipt = '000021'; // Match the number finalized by the runtime's model wrappers.
const quickReceipt = await exportModel(registrationModel);
const quick = readMetadata(quickReceipt.bytes);
assert.deepEqual(quick, {
  schema: 'efc.registration.v1',
  source: 'EFC',
  studentKey: 'enrollment-07',
  enrollmentKey: 'enrollment-07',
  registration: '0007',
  name,
  branch,
  branchId: 'center-tevragh',
  course,
  courseId: 'course-computing',
  courseType: 'quick',
  startDate: '2026-12-15',
  endDate: '2027-01-04',
  receiptNumber: '000021',
  receiptDate: '2026-12-14',
  schedule: {
    sessions: [{ day: 'tuesday', time: '16:00' }, { day: 'thursday', time: '18:00' }],
  },
});
assert(quickReceipt.fileName.endsWith('-تسجيل 0007-وصل 000021.pdf'));
assert.equal(JSON.stringify(registration), before, 'metadata export must not modify student records or history');
assert.deepEqual(readMetadata((await exportModel(registrationModel)).bytes), quick, 're-export preserves identities');

const otherPayment = window.receiptModelV4(registration, 0);
const statement = window.receiptModelV4(registration, null, true);
const monthViewOfRegistration = { ...registrationModel, derivedReceipt: true, receiptSource: 'payment-clone' };
for (const model of [otherPayment, statement, monthViewOfRegistration]) {
  const { bytes } = await exportModel(model);
  assert.doesNotMatch(bytes.toString('latin1'), /EFCATT1\.|\/Type \/Metadata/, 'only registration receipts contain attendance data');
}

const renewal = {
  ...registration,
  id: 'student-07-renewal',
  recordCode: 'enrollment-07-renewal',
  start: '2027-01-05',
  end: '2027-01-25',
  courseRenewalV75: {
    originalStudentId: registration.id,
    originalRecordCode: registration.recordCode,
  },
};
const renewed = readMetadata((await exportModel(window.receiptModelV4(renewal, 1))).bytes);
assert.equal(renewed.studentKey, quick.studentKey);
assert.notEqual(renewed.enrollmentKey, quick.enrollmentKey);
assert.equal(renewed.registration, quick.registration);
assert.equal(renewed.startDate, renewal.start);
students.splice(0);
const archivedOrigin = readMetadata((await exportModel(window.receiptModelV4(renewal, 1))).bytes);
assert.equal(archivedOrigin.studentKey, quick.studentKey, 'a renewal uses stored origin identity after the original is archived');

const monthly = {
  ...registration,
  id: 'student-08-monthly',
  recordCode: undefined,
  reg: 8,
  end: '',
  snapshot: { courseType: 'normal', billing: 'monthly' },
  registrationPaymentCode: '',
  registrationReceiptNo: 22,
  payments: [],
  schedule: undefined,
};
const ordinary = readMetadata((await exportModel(window.receiptModelV4(monthly))).bytes);
assert.equal(ordinary.courseType, 'normal');
assert.equal(ordinary.startDate, monthly.start);
assert.equal(ordinary.endDate ?? null, null);
assert.equal(ordinary.studentKey, monthly.id);
assert.equal(ordinary.enrollmentKey, monthly.id);
assert.equal(ordinary.receiptNumber, '22');
assert.equal(ordinary.registration, '0008');
assert.equal(ordinary.receiptDate ?? null, null, 'unpaid registration must not use its start date as a payment date');
assert.deepEqual(ordinary.schedule?.sessions ?? [], [], 'missing old schedules do not create attendance sessions');
const stoppedMonthly = readMetadata((await exportModel(window.receiptModelV4({
  ...monthly, active: false, end: '2026-12-18', stoppedAt: '2026-12-18',
}))).bytes);
assert.equal(stoppedMonthly.endDate, null, 'a monthly stop date is not a fixed course end');

const partial = {
  ...registration,
  schedule: { days: [
    { key: 'thursday', selected: true, time: '' },
    { key: 'sunday', selected: true, time: '19:00' },
    { key: 'monday', selected: false, time: '08:00' },
  ] },
};
const partialSchedule = readMetadata((await exportModel(window.receiptModelV4(partial, 1))).bytes);
assert.deepEqual(partialSchedule.schedule.sessions, [{ day: 'thursday', time: '' }, { day: 'sunday', time: '19:00' }],
  'preserve selected days and known times for the importer to review incomplete or out-of-slot schedules');

console.log('Attendance receipt PDF passed: XMP interoperability, source dates and identity, selected schedules, legacy records and registration-only embedding.');
