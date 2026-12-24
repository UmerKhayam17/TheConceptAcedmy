const mongoose = require('mongoose');

/** Article for the public website. Only `published` posts are visible without a login. */
const blogPostSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    /** Web address of the post. Fixed once published, so shared links and Google results keep working. */
    slug: { type: String, required: true, unique: true },
    category: { type: String, trim: true, default: 'General' },
    excerpt: { type: String, trim: true, default: '' },
    /** Editor document tree, always passed through utils/blogContent.cleanContent. Never HTML. */
    content: { type: mongoose.Schema.Types.Mixed, default: () => ({ type: 'doc', content: [] }) },
    author: { type: String, trim: true, default: '' },
    /** /uploads/blog/... (login needed); visitors get it through /public/blogs/:slug/images. */
    coverImage: { type: String, default: '' },
    /** SEO: empty title / description fall back to the post's own title and summary. */
    focusKeyword: { type: String, trim: true, default: '' },
    seoTitle: { type: String, trim: true, default: '' },
    metaDescription: { type: String, trim: true, default: '' },
    /** 0-100, worked out by the editor on every save (frontend lib/blogSeo). Shown in the list only. */
    seoScore: { type: Number, min: 0, max: 100 },
    status: { type: String, enum: ['draft', 'published'], default: 'draft' },
    /** First time it went live; kept when it is hidden and published again. */
    publishedAt: { type: Date },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

blogPostSchema.index({ status: 1, publishedAt: -1 });

module.exports = mongoose.model('BlogPost', blogPostSchema);
