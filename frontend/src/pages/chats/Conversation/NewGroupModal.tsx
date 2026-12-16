/**
 * components/Conversation/NewGroupModal.jsx
 * WhatsApp-exact new group modal
 */

import React, { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Check, ArrowLeft, ArrowRight, School, Camera } from "lucide-react";
import api, { useCreateGroup } from "@/services/socket/chat.api";
import { fetchAcademyClasses, fetchSectionsByClass } from "@/lib/studentManagementApi";
import { useAuth } from "@/hooks/useAuth";
import UserAvatar    from "../Shared/UserAvatar";

/**
 * "By class": pick a class (and optionally a section) to list its students — reached through
 * their parents' chat accounts — and the teachers assigned to it, with "Select all" per list.
 */
function ByClassPicker({ selected, onToggle, onAddMany }) {
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const classesQ = useQuery({ queryKey: ["chat-group-classes"], queryFn: () => fetchAcademyClasses({ status: "active" }) });
  const sectionsQ = useQuery({
    queryKey: ["chat-group-sections", classId],
    queryFn: () => fetchSectionsByClass(classId, { status: "active" }),
    enabled: Boolean(classId),
  });
  const peopleQ = useQuery({
    queryKey: ["chat-group-by-class", classId, sectionId],
    queryFn: () => api.usersByClass(classId, sectionId || undefined),
    enabled: Boolean(classId),
  });
  const isSel = (id) => selected.some((u) => u._id === id);
  const teachers = peopleQ.data?.teachers || [];
  const students = peopleQ.data?.students || [];
  const parentUsers = [];
  students.forEach((st) =>
    (st.parents || []).forEach((p) => {
      if (!parentUsers.some((x) => x._id === p._id)) parentUsers.push({ ...p, designation: `Parent of ${st.studentName}` });
    }),
  );
  const allTeachersOn = teachers.length > 0 && teachers.every((t) => isSel(t._id));
  const allParentsOn = parentUsers.length > 0 && parentUsers.every((p) => isSel(p._id));
  const selectCls = "h-10 w-full min-w-0 rounded-lg border border-[#d1d7db] bg-white px-2.5 text-[14px] outline-none focus:border-[#0867cc]";

  const Row = ({ user, sub }) => {
    const on = isSel(user._id);
    return (
      <button
        type="button"
        onClick={() => onToggle(user)}
        className="flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-[#f5f6f6]"
        style={{ borderBottom: "1px solid #f0f2f5" }}
      >
        <UserAvatar name={user.name} avatarUrl={user.profile_image} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px]" style={{ color: "#111b21" }}>{user.name}</p>
          <p className="truncate text-[12.5px]" style={{ color: "#8696a0" }}>{sub}</p>
        </div>
        <span
          className="flex h-[22px] w-[22px] flex-shrink-0 items-center justify-center rounded-full border-2"
          style={{ background: on ? "#0867cc" : "transparent", borderColor: on ? "#0867cc" : "#c4cdd3" }}
        >
          {on && <Check size={13} className="text-white" />}
        </span>
      </button>
    );
  };
  const Head = ({ label, count, allOn, onAll }) => (
    <div className="sticky top-0 z-10 flex items-center justify-between bg-[#f7f8fa] px-5 py-2" style={{ borderBottom: "1px solid #e9edef" }}>
      <span className="text-[12.5px] font-semibold uppercase tracking-wide" style={{ color: "#0867cc" }}>{label} ({count})</span>
      {count > 0 ? (
        <button type="button" onClick={onAll} className="text-[12.5px] font-semibold" style={{ color: "#0867cc" }}>
          {allOn ? "Unselect all" : "Select all"}
        </button>
      ) : null}
    </div>
  );

  return (
    <>
      <div className="grid grid-cols-2 gap-2 px-4 py-2.5" style={{ borderBottom: "1px solid #f0f2f5" }}>
        <select aria-label="Class" className={selectCls} value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(""); }}>
          <option value="">Choose class…</option>
          {(classesQ.data || []).map((c) => (
            <option key={c._id} value={c._id}>{c.className}</option>
          ))}
        </select>
        <select aria-label="Section" className={selectCls} value={sectionId} onChange={(e) => setSectionId(e.target.value)} disabled={!classId}>
          <option value="">All sections</option>
          {(sectionsQ.data || []).filter((sec) => !/left/i.test(sec.sectionName || "")).map((sec) => (
            <option key={sec._id} value={sec._id}>{sec.sectionName}</option>
          ))}
        </select>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" style={{ maxHeight: "52dvh" }}>
        {!classId ? (
          <p className="px-5 py-10 text-center text-[13.5px]" style={{ color: "#8696a0" }}>
            Choose a class to see its teachers and students' parents.
          </p>
        ) : peopleQ.isLoading ? (
          <p className="px-5 py-10 text-center text-[13.5px]" style={{ color: "#8696a0" }}>Loading…</p>
        ) : (
          <>
            <Head
              label="Teachers"
              count={teachers.length}
              allOn={allTeachersOn}
              onAll={() => onAddMany(teachers, allTeachersOn)}
            />
            {teachers.map((t) => <Row key={t._id} user={t} sub={t.designation || "Teacher"} />)}
            {teachers.length === 0 ? <p className="px-5 py-3 text-[13px]" style={{ color: "#8696a0" }}>No teachers assigned.</p> : null}
            <Head
              label="Students (parents)"
              count={students.length}
              allOn={allParentsOn}
              onAll={() => onAddMany(parentUsers, allParentsOn)}
            />
            {students.map((st) =>
              (st.parents || []).length ? (
                st.parents.map((p) => (
                  <Row key={st._id + p._id} user={p} sub={`Parent of ${st.studentName}${st.rollNumber ? ` · ${st.rollNumber}` : ""}`} />
                ))
              ) : (
                <div key={st._id} className="flex items-center gap-3 px-5 py-2.5 opacity-60" style={{ borderBottom: "1px solid #f0f2f5" }}>
                  <UserAvatar name={st.studentName} avatarUrl={undefined} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px]" style={{ color: "#111b21" }}>{st.studentName}</p>
                    <p className="truncate text-[12.5px]" style={{ color: "#8696a0" }}>No parent app account</p>
                  </div>
                </div>
              ),
            )}
          </>
        )}
      </div>
    </>
  );
}

export default function NewGroupModal({ onClose }) {
  const createGroup = useCreateGroup();
  const { user: me } = useAuth();
  const staff = me?.role !== "parent";
  const [mode, setMode] = useState("search");
  const [step,     setStep]     = useState(1);
  const [query,    setQuery]    = useState("");
  const [users,    setUsers]    = useState([]);
  const [selected, setSelected] = useState([]);
  const [title,    setTitle]    = useState("");
  const [photo, setPhoto] = useState({ url: "", uploading: false });
  const photoInput = React.useRef(null);

  const pickPhoto = async (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("Choose an image for the group photo."); return; }
    setError("");
    setPhoto({ url: "", uploading: true });
    try {
      const res = await api.uploadFile(file, "", undefined);
      setPhoto({ url: res.file.url, uploading: false });
    } catch (e) {
      setPhoto({ url: "", uploading: false });
      setError(e?.message || "Could not upload the photo.");
    }
  };
  const [loading,  setLoading]  = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.searchUsers(query);
        setUsers(res.users || []);
      } catch { setUsers([]); }
      finally { setLoading(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const toggleSelect = (user) => {
    setSelected((prev) =>
      prev.find((u) => u._id === user._id)
        ? prev.filter((u) => u._id !== user._id)
        : [...prev, user]
    );
  };

  /** Select (or, when all already are, unselect) a whole list at once. */
  const addMany = (list, unselect) => {
    setSelected((prev) => {
      if (unselect) return prev.filter((u) => !list.some((x) => x._id === u._id));
      const next = [...prev];
      list.forEach((u) => { if (!next.some((x) => x._id === u._id)) next.push(u); });
      return next;
    });
  };

  const handleCreate = async () => {
    if (!title.trim()) return;
    if (!selected.length) {
      setError("Add at least one member.");
      return;
    }
    setCreating(true);
    setError("");
    try {
      await createGroup.mutateAsync({
        title: title.trim(),
        participantIds: selected.map((u) => u._id),
        ...(photo.url ? { avatar: photo.url } : {}),
      });
      onClose();
    } catch (e) {
      console.error(e);
      setError(e?.data?.error || e?.message || "Could not create group.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 sm:items-center sm:p-4">
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-auto sm:max-h-[90dvh] sm:max-w-[460px] sm:rounded-lg">
        {/* Header */}
        <div
          className="flex items-center gap-3 px-5 py-4"
          style={{ background: "#0867cc", minHeight: 58 }}
        >
          <button onClick={step === 1 ? onClose : () => setStep(1)} className="text-white/90 hover:text-white">
            <ArrowLeft size={20} />
          </button>
          <div>
            <h3 className="text-white font-medium text-[17px]">
              {step === 1 ? "Add group members" : "New group"}
            </h3>
            {step === 1 && (
              <p className="text-white/70 text-[12px]">
                {selected.length === 0 ? "Add members" : `${selected.length} of 1024 selected`}
              </p>
            )}
          </div>
        </div>

        {step === 1 && (
          <>
            {staff ? (
              <div className="grid grid-cols-2 gap-1 px-4 pt-2.5" role="tablist" aria-label="Add people">
                {[["search", "Search people"], ["class", "By class"]].map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={mode === k}
                    onClick={() => setMode(k)}
                    className="flex h-9 items-center justify-center gap-1.5 rounded-lg text-[13.5px] font-semibold"
                    style={mode === k ? { background: "#E3EEFC", color: "#0867cc" } : { background: "#f0f2f5", color: "#54656f" }}
                  >
                    {k === "class" ? <School size={15} /> : <Search size={15} />} {label}
                  </button>
                ))}
              </div>
            ) : null}

            {mode === "class" && staff ? (
              <ByClassPicker selected={selected} onToggle={toggleSelect} onAddMany={addMany} />
            ) : (
            <>
            {/* Search */}
            <div className="px-4 py-2.5" style={{ borderBottom: "1px solid #f0f2f5" }}>
              <div className="flex items-center gap-2 rounded-lg px-3" style={{ background: "#f0f2f5", height: 36 }}>
                <Search size={15} style={{ color: "#8696a0" }} />
                <input
                  autoFocus
                  type="text"
                  placeholder="Search name or number"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="flex-1 bg-transparent text-[14px] outline-none"
                  style={{ color: "#3b4a54" }}
                />
              </div>
            </div>

            {/* List */}
            <div className="min-h-0 flex-1 overflow-y-auto sm:max-h-[50vh]">
              {users.map((u) => {
                const isSel = !!selected.find((s) => s._id === u._id);
                return (
                  <button
                    key={u._id}
                    onClick={() => toggleSelect(u)}
                    className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-[#f5f6f6] transition-colors"
                    style={{ borderBottom: "1px solid #f0f2f5" }}
                  >
                    <UserAvatar name={u.name} avatarUrl={u.profile_image} size={46} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] truncate" style={{ color: "#111b21" }}>{u.name}</p>
                      <p className="text-[13px] truncate" style={{ color: "#8696a0" }}>{u.designation || u.email}</p>
                    </div>
                    <div
                      className="w-[22px] h-[22px] rounded-full flex items-center justify-center flex-shrink-0 border-2 transition-all"
                      style={{
                        background: isSel ? "#0867cc" : "transparent",
                        borderColor: isSel ? "#0867cc" : "#c4cdd3",
                      }}
                    >
                      {isSel && <Check size={13} className="text-white" />}
                    </div>
                  </button>
                );
              })}
            </div>

            </>
            )}

            {/* Always-visible footer: count + Next */}
            <div className="flex flex-shrink-0 items-center justify-between gap-3 border-t border-[#e9edef] bg-white px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <span className="text-[13.5px] font-medium" style={{ color: "#3b4a54" }}>
                {selected.length ? `${selected.length} selected` : "Select people to add"}
              </span>
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={!selected.length}
                className="flex h-10 items-center gap-2 rounded-lg px-5 text-[14px] font-semibold text-white shadow-sm transition-opacity disabled:opacity-40"
                style={{ background: "#0867cc" }}
              >
                Next <ArrowRight size={17} />
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Group icon + name */}
            <div
              className="flex flex-shrink-0 items-center gap-4 px-5 py-5"
              style={{ borderBottom: "1px solid #f0f2f5" }}
            >
              <button
                type="button"
                onClick={() => photoInput.current?.click()}
                disabled={photo.uploading}
                className="relative grid h-16 w-16 flex-shrink-0 place-items-center overflow-hidden rounded-full border-2 border-dashed border-[#BFD6F5] bg-[#F1F6FD] text-[#0867cc] transition hover:border-[#0867cc]"
                title={photo.url ? "Change group photo" : "Add group photo"}
                aria-label={photo.url ? "Change group photo" : "Add group photo"}
              >
                {photo.url ? (
                  <UserAvatar name={title || "Group"} avatarUrl={photo.url} size={64} isGroup />
                ) : (
                  <span className="flex flex-col items-center text-[10px] font-semibold leading-tight">
                    <Camera size={20} />
                    {photo.uploading ? "Uploading…" : "Add photo"}
                  </span>
                )}
              </button>
              <input
                ref={photoInput}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = ""; }}
              />
              <div className="flex-1 border-b-2 border-[#0867cc] pb-1">
                <input
                  autoFocus
                  type="text"
                  placeholder="Group name (required)"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full text-[16px] outline-none bg-transparent"
                  style={{ color: "#111b21" }}
                  maxLength={100}
                />
              </div>
            </div>

            <div className="flex flex-shrink-0 items-center justify-between bg-[#f7f8fa] px-5 py-2" style={{ borderBottom: "1px solid #e9edef" }}>
              <span className="text-[12.5px] font-semibold uppercase tracking-wide" style={{ color: "#0867cc" }}>
                Participants ({selected.length})
              </span>
              <button type="button" onClick={() => setStep(1)} className="text-[12.5px] font-semibold" style={{ color: "#0867cc" }}>
                Edit
              </button>
            </div>

            {/* Only this list scrolls, so the footer is always visible */}
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
              <div className="grid grid-cols-1 gap-x-2 min-[420px]:grid-cols-2">
                {selected.map((u) => (
                  <div key={u._id} className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5">
                    <UserAvatar name={u.name} avatarUrl={u.profile_image} size={30} />
                    <span className="truncate text-[13px]" style={{ color: "#3b4a54" }}>{u.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {error && (
              <p className="flex-shrink-0 px-5 pt-2 text-[13px] text-red-600">{error}</p>
            )}

            <div className="flex flex-shrink-0 items-center justify-between gap-3 border-t border-[#e9edef] bg-white px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex h-10 items-center gap-1.5 rounded-lg border border-[#0867cc] px-4 text-[14px] font-semibold"
                style={{ color: "#0867cc" }}
              >
                <ArrowLeft size={16} /> Back
              </button>
              <button
                type="button"
                disabled={!title.trim() || creating || !selected.length || photo.uploading}
                onClick={handleCreate}
                title={!title.trim() ? "Enter a group name first" : "Create the group"}
                className="flex h-10 items-center gap-2 rounded-lg px-5 text-[14px] font-semibold text-white shadow-sm transition-opacity disabled:opacity-40"
                style={{ background: "#0867cc" }}
              >
                <Check size={17} /> {creating ? "Creating…" : "Create group"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}