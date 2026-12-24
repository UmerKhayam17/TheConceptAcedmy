const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const ApiError = require('../utils/ApiError');
const BlogPost = require('../models/BlogPost');
const { cleanContent, contentText, contentImages } = require('../utils/blogContent');

const IMAGE_DIR = path.join(__dirname, '../../uploads/blog');
const IMAGE_URL = '/uploads/blog/';
const WORDS_PER_MINUTE = 200;
const AUTO_EXCERPT_LENGTH = 160;

function slugify(title) {
  return String(title || '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f'’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .slice(0, 80)
    .replace(/^-+|-+$/g, '');
}

/** The link the author chose, or one made from the title. `exceptId` is the post being edited. */
async function chooseSlug({ slug, title }, exceptId = null) {
  const isTaken = (value) => BlogPost.exists({ slug: value, _id: { $ne: exceptId } });
  const chosen = slugify(slug);
  if (chosen) {
    if (await isTaken(chosen)) throw new ApiError(409, 'Another post already uses this link. Choose a different one');
    return chosen;
  }
  const base = slugify(title) || 'post';
  return (await isTaken(base)) ? `${base}-${crypto.randomBytes(3).toString('hex')}` : base;
}

const imageFile = (url) => path.join(IMAGE_DIR, path.basename(url));

/** Cover and article pictures of a post, as /uploads/blog/... paths. */
function postImages(post) {
  return [...new Set([post.coverImage, ...contentImages(post.content)].filter(Boolean))];
}

/** Store one picture. It stays private (login needed) until a published post uses it. */
async function saveImage(file) {
  if (!file) throw new ApiError(400, 'Choose a picture to upload');
  await fs.promises.mkdir(IMAGE_DIR, { recursive: true });
  const name = `${crypto.randomUUID()}${file.safeType.ext}`;
  await fs.promises.writeFile(path.join(IMAGE_DIR, name), file.buffer);
  return { path: `${IMAGE_URL}${name}` };
}

/** Delete pictures a post no longer uses, unless another post still does. */
async function removeUnusedImages(urls) {
  if (!urls.length) return;
  const others = await BlogPost.find().select('coverImage content').lean();
  const used = new Set(others.flatMap(postImages));
  await Promise.all(
    urls.filter((url) => !used.has(url)).map((url) => fs.promises.rm(imageFile(url), { force: true }).catch(() => {}))
  );
}

function assertValid(post) {
  if (postImages(post).some((url) => !fs.existsSync(imageFile(url)))) {
    throw new ApiError(400, 'A picture in this post is missing. Please add it again');
  }
  if (post.status === 'published' && !contentText(post.content) && !contentImages(post.content).length) {
    throw new ApiError(400, 'Write the article before publishing it');
  }
}

/** What website visitors may see. */
function toPublic(post, { withContent = false } = {}) {
  const text = contentText(post.content);
  const words = text.split(' ').filter(Boolean).length;
  const autoExcerpt =
    text.length > AUTO_EXCERPT_LENGTH ? `${text.slice(0, AUTO_EXCERPT_LENGTH).replace(/\s+\S*$/, '')}…` : text;
  return {
    slug: post.slug,
    title: post.title,
    category: post.category,
    excerpt: post.excerpt || autoExcerpt,
    author: post.author,
    publishedAt: post.publishedAt,
    readMinutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
    coverImage: post.coverImage,
    ...(withContent
      ? {
          content: post.content,
          seoTitle: post.seoTitle || post.title,
          metaDescription: post.metaDescription || post.excerpt || autoExcerpt,
          updatedAt: post.updatedAt,
        }
      : {}),
  };
}

async function listPosts() {
  return BlogPost.find().select('-content').populate('createdBy', 'name').sort({ createdAt: -1 }).lean();
}

async function getPost(id) {
  const post = await BlogPost.findById(id);
  if (!post) throw new ApiError(404, 'Blog post not found');
  return post;
}

async function createPost(data, userId) {
  const post = new BlogPost({
    ...data,
    content: cleanContent(data.content),
    slug: await chooseSlug(data),
    createdBy: userId,
    updatedBy: userId,
  });
  assertValid(post);
  if (post.status === 'published') post.publishedAt = new Date();
  return post.save();
}

async function updatePost(id, { slug, ...data }, userId) {
  const post = await getPost(id);
  const before = postImages(post);
  if (slug !== undefined && slug !== post.slug) {
    if (post.publishedAt) throw new ApiError(400, 'The link cannot be changed after the post was published');
    post.slug = await chooseSlug({ slug, title: data.title || post.title }, post._id);
  }
  post.set({ ...data, updatedBy: userId });
  if (data.content) post.content = cleanContent(data.content);
  if (!post.category) post.category = 'General';
  assertValid(post);
  if (post.status === 'published' && !post.publishedAt) post.publishedAt = new Date();
  await post.save();

  const now = postImages(post);
  await removeUnusedImages(before.filter((url) => !now.includes(url)));
  return post;
}

async function deletePost(id) {
  const post = await BlogPost.findByIdAndDelete(id);
  if (!post) throw new ApiError(404, 'Blog post not found');
  await removeUnusedImages(postImages(post));
}

async function listPublished({ page, limit }) {
  const filter = { status: 'published' };
  const [posts, total] = await Promise.all([
    BlogPost.find(filter)
      .sort({ publishedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    BlogPost.countDocuments(filter),
  ]);
  return { posts: posts.map((p) => toPublic(p)), total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

async function findPublished(slug) {
  const post = await BlogPost.findOne({ slug: String(slug), status: 'published' }).lean();
  if (!post) throw new ApiError(404, 'Blog post not found');
  return post;
}

async function getPublished(slug) {
  return toPublic(await findPublished(slug), { withContent: true });
}

/** File path of a picture, only when this published post really uses it. */
async function getPublishedImagePath(slug, name) {
  const post = await findPublished(slug);
  const url = postImages(post).find((item) => path.basename(item) === name);
  if (!url || !fs.existsSync(imageFile(url))) throw new ApiError(404, 'Image not found');
  return imageFile(url);
}

module.exports = {
  saveImage,
  listPosts,
  getPost,
  createPost,
  updatePost,
  deletePost,
  listPublished,
  getPublished,
  getPublishedImagePath,
};
