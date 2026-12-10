/**
 * controllers/user.chat.controller.js
 * Search company users to start conversations with.
 */

const User = require("../../models/User");
const Role = require("../../models/Role");
const UserPresence = require("../../models/chat/userPresence.chat.model");
const { roleNameOfUser } = require("../../utils/systemAdmin");
const { escapeRegex, clampLimit } = require("../../services/socket/utils/chatAccess");

/**
 * Who can be found in chat search:
 *  - Staff (admin, teacher, accountant, …) can find everyone, by name or email, and see emails.
 *  - Parents can find staff only, by name only, and never see email addresses.
 *    So a parent cannot list other parents (or harvest their login emails, which double as
 *    portal usernames).
 * Record-only staff (canLogin: false) are never listed — they cannot read chat.
 */
// The parent role id never changes at runtime: look it up once, not on every keystroke.
let parentRoleIdCache = null;
async function getParentRoleId() {
  if (!parentRoleIdCache) {
    const role = await Role.findOne({ name: "parent" }).select("_id").lean();
    parentRoleIdCache = role?._id || null;
  }
  return parentRoleIdCache;
}

exports.searchUsers = async (req, res) => {
  try {
    const myId = req.user._id;
    const q = String(req.query.q || "").trim().slice(0, 60);
    // Staff building chats/groups need the whole directory, not just the first 20 names.
    const limit = roleNameOfUser(req.user) === "parent"
      ? clampLimit(req.query.limit, 20, 30)
      : clampLimit(req.query.limit, q ? 100 : 500, 1000);
    const isParentViewer = roleNameOfUser(req.user) === "parent";
    const pattern = { $regex: escapeRegex(q), $options: "i" };

    const filter = {
      _id: { $ne: myId },
      isActive: true,
      canLogin: { $ne: false },
      $or: isParentViewer ? [{ name: pattern }] : [{ name: pattern }, { email: pattern }],
    };
    if (isParentViewer) {
      const parentRoleId = await getParentRoleId();
      if (parentRoleId) filter.role = { $ne: parentRoleId };
    }

    const users = await User.find(filter)
      .select(isParentViewer ? "name profileImage designation role" : "name email profileImage designation role")
      .populate("role", "name")
      .sort({ name: 1 })
      .limit(isParentViewer && !q ? clampLimit(req.query.limit, 40, 80) : limit)
      .lean();

    // Attach presence
    const presences = await UserPresence.find({
      userId: { $in: users.map((u) => u._id) },
    }).lean();

    const presenceMap = {};
    presences.forEach((p) => { presenceMap[p.userId.toString()] = p.status; });

    const result = users.map((u) => ({
      ...u,
      roleName: u.role && typeof u.role === "object" ? u.role.name : "",
      profile_image: u.profileImage,
      onlineStatus: presenceMap[u._id.toString()] || "offline",
    }));

    res.json({ ok: true, users: result });
  } catch (err) {
    res.status(500).json({ ok: false, error: "Server error" });
  }
};

/**
 * Group building by class (staff only): the class/section's students with their parents'
 * chat accounts, plus the teachers assigned to that class/section in the active session.
 * GET /chat/users/by-class?classId=&sectionId=
 */
exports.usersByClass = async (req, res) => {
  try {
    if (roleNameOfUser(req.user) === "parent") return res.status(403).json({ ok: false, error: "Not allowed" });
    const mongoose = require("mongoose");
    const AcademyStudent = require("../../models/academy/AcademyStudent");
    const TeacherAssignment = require("../../models/timetable/TeacherAssignment");
    const Session = require("../../models/Session");
    const { parentIdsByStudent } = require("../../services/parentNotifyService");
    const { classId, sectionId } = req.query;
    if (!mongoose.Types.ObjectId.isValid(String(classId || ""))) {
      return res.status(400).json({ ok: false, error: "Choose a class" });
    }
    const sq = { classId, status: { $in: ["active", "pending_fee"] } };
    if (sectionId && mongoose.Types.ObjectId.isValid(String(sectionId))) sq.sectionId = sectionId;
    const students = await AcademyStudent.find(sq)
      .select("studentName rollNumber fatherName guardianEmail phone sectionId")
      .sort({ studentName: 1 })
      .lean();
    const parentMap = await parentIdsByStudent(students);
    const parentIds = [...new Set([...parentMap.values()].flat())];

    const session = await Session.findOne({ isActive: true }).select("_id").lean();
    const aq = { class: classId, isActive: { $ne: false } };
    if (sq.sectionId) aq.section = sectionId;
    if (session) aq.session = session._id;
    const teacherIds = (await TeacherAssignment.distinct("teacher", aq)).map(String);

    const users = await User.find({
      _id: { $in: [...parentIds, ...teacherIds], $ne: req.user._id },
      isActive: true,
      canLogin: { $ne: false },
    })
      .select("name email profileImage designation role")
      .populate("role", "name")
      .lean();
    const presences = await UserPresence.find({ userId: { $in: users.map((u) => u._id) } }).lean();
    const online = new Set(presences.filter((p) => p.status === "online").map((p) => String(p.userId)));
    const shape = (u) => ({
      _id: String(u._id),
      name: u.name,
      email: u.email,
      designation: u.designation || "",
      roleName: u.role && typeof u.role === "object" ? u.role.name : "",
      profile_image: u.profileImage,
      onlineStatus: online.has(String(u._id)) ? "online" : "offline",
    });
    const byId = new Map(users.map((u) => [String(u._id), u]));

    res.json({
      ok: true,
      teachers: teacherIds.filter((id) => byId.has(id)).map((id) => shape(byId.get(id))).sort((a, b) => a.name.localeCompare(b.name)),
      students: students.map((s) => ({
        _id: String(s._id),
        studentName: s.studentName,
        rollNumber: s.rollNumber || "",
        fatherName: s.fatherName || "",
        parents: (parentMap.get(String(s._id)) || []).filter((id) => byId.has(id)).map((id) => shape(byId.get(id))),
      })),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: "Server error" });
  }
};
