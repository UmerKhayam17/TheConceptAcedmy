const ApiError = require('../utils/ApiError');
const WebsiteAchiever = require('../models/WebsiteAchiever');
const runOnce = require('../utils/runOnce');
const { removeUnusedPhoto, seedBrochurePhoto } = require('./websitePhotoService');
const { syncResource } = require('./realtime/realtimeService');

/** Students printed in the academy brochure. */
const BROCHURE_ACHIEVERS = [
  { category: 'position', name: 'Maryam Ghaffar', result: '2nd Position', note: 'FBISE SSC Exams 2023-24' },
  { category: 'class12', name: 'Maryum Gaffar', result: '97%' },
  { category: 'class12', name: 'Muhammad Anas', result: '96%' },
  { category: 'class12', name: 'Hafsa', result: '95%' },
  { category: 'class12', name: 'M. Taha Rana', result: '95%' },
  { category: 'class12', name: 'Kaleem Ullah', result: '95%' },
  { category: 'class11', name: 'Dilawar Abbas', result: '93%' },
  { category: 'class11', name: 'Sayeda Rubab', result: '92%' },
  { category: 'class11', name: 'Rida Saqib', result: '92%' },
  { category: 'class11', name: 'Huda Sehar', result: '92%' },
  { category: 'class11', name: 'Hooria Ajmal', result: '90%' },
  { category: 'class10', name: 'Fatima Gaffar', result: '98%' },
  { category: 'class10', name: 'Azka Ahmed', result: '96%' },
  { category: 'class10', name: 'Miskaat Sayed', result: '95%' },
  { category: 'class10', name: 'Ali Hassan', result: '95%' },
  { category: 'class10', name: 'Mehreen Wazir', result: '94%' },
  { category: 'class9', name: 'Hira Haneef', result: '97%' },
  { category: 'class9', name: 'Haider Ali', result: '97%' },
  { category: 'class9', name: 'Amna Sehar', result: '96%' },
  { category: 'class9', name: 'Sayed Abdullah Shah', result: '96%' },
  { category: 'class9', name: 'Afnan Shaheen', result: '94%' },
  { category: 'mdcat', name: 'Muhammad Ahmad' },
  { category: 'mdcat', name: 'Ayesha Khalid' },
  { category: 'mdcat', name: 'Laiba Fayaz' },
  { category: 'mdcat', name: 'Ayesha Rafi' },
  { category: 'mdcat', name: 'Maria Khalil' },
  { category: 'mdcat', name: 'Mohib Ullah Khan' },
  { category: 'mdcat', name: 'Eman Ahmed' },
  { category: 'mdcat', name: 'Abdul Mateen' },
  { category: 'mdcat', name: 'Hifza Rahim' },
  { category: 'mdcat', name: 'Muhammad Mahad' },
];

const sync = (action, id) => syncResource('achiever', 'websiteAchievers', action, id);

/** Position holders: 1st before 2nd. Everyone else: highest marks first. Equal results keep the order they were added. */
function byResult(a, b) {
  const [x, y] = [parseFloat(a.result), parseFloat(b.result)];
  if (Number.isNaN(x) || Number.isNaN(y)) return Number(Number.isNaN(x)) - Number(Number.isNaN(y));
  return a.category === 'position' && b.category === 'position' ? x - y : y - x;
}

const find = async (filter, fields) =>
  (await WebsiteAchiever.find(filter).select(fields).sort({ createdAt: 1, _id: 1 }).lean()).sort(byResult);
const list = () => find({});
const listPublic = () => find({ visible: true }, 'name category result note photo');

async function create(data) {
  const achiever = await WebsiteAchiever.create(data);
  sync('created', achiever._id);
  return achiever;
}

async function update(id, data) {
  const before = await WebsiteAchiever.findByIdAndUpdate(id, data, { runValidators: true });
  if (!before) throw new ApiError(404, 'This achiever no longer exists');
  if (data.photo !== undefined && data.photo !== before.photo) await removeUnusedPhoto(before.photo);
  sync('updated', id);
  return WebsiteAchiever.findById(id);
}

async function remove(id) {
  const achiever = await WebsiteAchiever.findByIdAndDelete(id);
  if (!achiever) throw new ApiError(404, 'This achiever no longer exists');
  await removeUnusedPhoto(achiever.photo);
  sync('deleted', id);
}

/** Adds the brochure students one time only, so deleted ones do not come back on restart. */
const seedBrochureAchieversOnce = () =>
  runOnce('website-achievers-from-brochure', async () => {
    if (!(await WebsiteAchiever.exists({}))) await WebsiteAchiever.insertMany(BROCHURE_ACHIEVERS);
  });

/** Adds the brochure photos to the brochure students that are still in the list. */
const seedBrochureAchieverPhotosOnce = () =>
  runOnce('website-achiever-photos-from-brochure', async () => {
    for (const { category, name } of BROCHURE_ACHIEVERS) {
      const achiever = await WebsiteAchiever.findOne({ category, name, photo: { $in: ['', null] } });
      if (achiever) await achiever.set({ photo: await seedBrochurePhoto(category, name) }).save();
    }
  });

module.exports = { list, listPublic, create, update, remove, seedBrochureAchieversOnce, seedBrochureAchieverPhotosOnce };
