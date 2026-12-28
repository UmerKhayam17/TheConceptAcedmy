const ApiError = require('../utils/ApiError');
const WebsiteTeacher = require('../models/WebsiteTeacher');
const runOnce = require('../utils/runOnce');
const { removeUnusedPhoto, seedBrochurePhoto } = require('./websitePhotoService');
const { syncResource } = require('./realtime/realtimeService');

const COUNCIL_ROLE = 'Mentor & Academic Council';

/** People printed in the academy brochure, in its order. Photos: assets/website/faculty-<photo>.webp */
const BROCHURE_FACULTY = [
  { photo: 'mian-imran-khaliq', name: 'Mian Imran Khaliq', group: 'leadership', role: 'Founder & CEO', subjects: ['Physics'] },
  { photo: 'syed-waseem-hassan-shah', name: 'Syed Waseem Hassan Shah', group: 'leadership', role: 'Director / Principal' },
  { photo: 'shaheen-shah', name: 'Prof. Shaheen Shah', group: 'leadership', role: 'Vice Principal', subjects: ['Chemistry'] },
  { photo: 'aftab-ahmed', name: 'Prof. Aftab Ahmed', group: 'leadership', role: 'Director Academics', subjects: ['Mathematics'] },
  { photo: 'muhammad-ikram', name: 'Prof. Muhammad Ikram', group: 'leadership', role: 'Director Coordination', subjects: ['Physics'] },
  { photo: 'sajid-hussain', name: 'Sajid Hussain', group: 'leadership', role: 'Director Finance' },
  { photo: 'ajaz-ahmed', name: 'Prof. Ajaz Ahmed', group: 'council', role: COUNCIL_ROLE },
  { photo: 'kashif-ali', name: 'Prof. Dr. Kashif Ali', group: 'council', role: COUNCIL_ROLE, subjects: ['Biology'] },
  { photo: 'saqib-nazir', name: 'Prof. Saqib Nazir', group: 'council', role: COUNCIL_ROLE, subjects: ['English'] },
  { photo: 'fahad-atta', name: 'Fahad Atta', subjects: ['Physics'] },
  { photo: 'sajid-kazmi', name: 'Sajid Kazmi', subjects: ['Biology'] },
  { photo: 'muneeb-ashraf', name: 'Muneeb Ashraf', subjects: ['Biology'] },
  { photo: 'zubaria-shokat', name: 'Zubaria Shokat', subjects: ['English'] },
  { photo: 'abid-malik', name: 'Prof. Abid Malik', subjects: ['English'] },
  { photo: 'zahid-farooq', name: 'Zahid Farooq', subjects: ['English'] },
  { photo: 'muhammad-bilal', name: 'Muhammad Bilal', subjects: ['Chemistry'] },
  { photo: 'zahoor-ali', name: 'Zahoor Ali', subjects: ['Chemistry'] },
  { photo: 'ahmedullah', name: 'Ahmedullah', subjects: ['Mathematics'] },
  { photo: 'shaheer-abbas', name: 'Shaheer Abbas', subjects: ['Mathematics'] },
  { photo: 'ihsanullah-khan', name: 'Ihsanullah Khan', subjects: ['Computer Science'] },
  { photo: 'akhtar-ali', name: 'Akhtar Ali', subjects: ['Computer Science'] },
  { photo: 'usama-rustam', name: 'Usama Rustam', subjects: ['Computer Science'] },
  { photo: 'roohul-amin', name: 'Roohul Amin', subjects: ['Islamiat'] },
  { photo: 'ajmal-khan', name: 'Ajmal Khan', subjects: ['Islamiat'] },
  { photo: 'zainab-aslam', name: 'Zainab Aslam', subjects: ['Islamiat'] },
  { photo: 'tariq-naeem', name: 'Tariq Naeem', subjects: ['Urdu'] },
  { photo: 'yasir-iqbal', name: 'Yasir Iqbal', subjects: ['Urdu'] },
  { photo: 'zahoor-ahmed', name: 'Zahoor Ahmed', subjects: ['Urdu'] },
  { photo: 'chan-shahzad', name: 'Chan Shahzad', subjects: ['Pakistan Studies'] },
  { photo: 'asadullah-jan', name: 'Asadullah Jan', subjects: ['Economics & Statistics'], note: 'Gold Medalist' },
  { photo: 'waqas-ali', name: 'Waqas Ali', subjects: ['Biotechnology'] },
];

const GONE = 'This person is no longer in the list';
const sync = (action, id) => syncResource('faculty', 'websiteTeachers', action, id);

const find = (filter, fields) => WebsiteTeacher.find(filter).select(fields).sort({ position: 1, createdAt: 1, _id: 1 }).lean();
const list = () => find({});
const listPublic = () => find({ visible: true }, 'name subjects group role note photo');

/** Everyone needs a place on the page, and leaders need a title. */
function assertPlace({ subjects, group, role }) {
  if (!group && !subjects.length) throw new ApiError(400, 'Choose at least one subject, or Leadership or Council');
  if (group && !role) throw new ApiError(400, 'Write the role, for example Vice Principal');
}

/** New people are shown last in their sections. */
async function create(data) {
  const last = await WebsiteTeacher.findOne().sort({ position: -1 }).select('position').lean();
  const teacher = new WebsiteTeacher({ ...data, position: (last?.position ?? 0) + 1 });
  assertPlace(teacher);
  await teacher.save();
  sync('created', teacher._id);
  return teacher;
}

async function update(id, data) {
  const teacher = await WebsiteTeacher.findById(id);
  if (!teacher) throw new ApiError(404, GONE);
  const oldPhoto = teacher.photo;
  teacher.set(data);
  assertPlace(teacher);
  await teacher.save();
  if (teacher.photo !== oldPhoto) await removeUnusedPhoto(oldPhoto);
  sync('updated', id);
  return teacher;
}

/** Two people change places. */
async function swap(firstId, secondId) {
  const people = await WebsiteTeacher.find({ _id: { $in: [firstId, secondId] } }).select('position').lean();
  if (people.length !== 2) throw new ApiError(404, GONE);
  const [a, b] = people;
  await WebsiteTeacher.bulkWrite([
    { updateOne: { filter: { _id: a._id }, update: { $set: { position: b.position } } } },
    { updateOne: { filter: { _id: b._id }, update: { $set: { position: a.position } } } },
  ]);
  sync('updated', firstId);
}

async function remove(id) {
  const teacher = await WebsiteTeacher.findByIdAndDelete(id);
  if (!teacher) throw new ApiError(404, GONE);
  await removeUnusedPhoto(teacher.photo);
  sync('deleted', id);
}

/** Adds the brochure faculty one time only, so deleted people do not come back on restart. */
const seedBrochureFacultyOnce = () =>
  runOnce('website-faculty-from-brochure', async () => {
    if (await WebsiteTeacher.exists({})) return;
    const people = [];
    for (const [i, person] of BROCHURE_FACULTY.entries()) {
      people.push({ ...person, position: i + 1, photo: await seedBrochurePhoto('faculty', person.photo) });
    }
    await WebsiteTeacher.insertMany(people);
  });

module.exports = { list, listPublic, create, update, swap, remove, seedBrochureFacultyOnce };
