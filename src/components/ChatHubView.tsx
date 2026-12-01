import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Ban,
  Flag,
  Flame,
  Globe,
  LogIn,
  Lock,
  MessageSquare,
  Send,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { wsClient } from '../lib/wsClient';
import {
  blockUserInChat,
  listAllStudentsAndUsers,
  listBlockedUsers,
  listChatMessages,
  makeSafeId,
  muteUserInChat,
  reportChatMessage,
  saveChatMessage,
  softDeleteChatMessage,
  unblockUserInChat,
} from '../services/firestoreService';
import type {
  ChatChannelType,
  ChatMessageRecord,
  UserProfile,
} from '../types/game';

export function ChatHubView() {
  const { profile, isTeacher, signInWithGoogle } = useAuth();

  const [channelType, setChannelType] = useState<ChatChannelType>('global');
  const [privatePeer, setPrivatePeer] = useState<UserProfile | null>(null);
  const [roster, setRoster] = useState<UserProfile[]>([]);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [inputText, setInputText] = useState('');
  const [chatWarning, setChatWarning] = useState<string | null>(null);
  const [reportingMsg, setReportingMsg] = useState<ChatMessageRecord | null>(
    null
  );
  const [reportReason, setReportReason] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  const channelKey = useMemo(() => {
    if (channelType === 'global') return 'global';
    if (channelType === 'challenge') return 'challenge_arena';
    if (channelType === 'class') {
      const cls = (profile?.className || 'umum')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '_');
      return `class_${cls}`;
    }
    if (channelType === 'private' && profile && privatePeer) {
      const pair = [profile.uid, privatePeer.uid].sort();
      return `private_${pair[0]}_${pair[1]}`;
    }
    return 'global';
  }, [channelType, profile?.uid, profile?.className, privatePeer?.uid]);

  useEffect(() => {
    if (!profile) return;
    Promise.all([
      listAllStudentsAndUsers(),
      listBlockedUsers(profile.uid),
    ])
      .then(([users, blocked]) => {
        setRoster(users.filter((u) => u.uid !== profile.uid));
        setBlockedIds(blocked);
      })
      .catch(() => {});
  }, [profile?.uid]);

  useEffect(() => {
    if (!profile || (channelType === 'private' && !privatePeer)) {
      setMessages([]);
      return;
    }

    let active = true;
    wsClient.send({ type: 'chat:join', channelKey });

    listChatMessages(channelKey)
      .then((hist) => {
        if (active) setMessages(hist);
      })
      .catch(() => {});

    const unsub = wsClient.subscribe((msg) => {
      if (msg.type === 'chat:message' && msg.message) {
        const incoming = msg.message as ChatMessageRecord;
        if (incoming.channelKey === channelKey) {
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );
        }
      } else if (msg.type === 'chat:deleted' && typeof msg.messageId === 'string') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.messageId
              ? {
                  ...m,
                  deleted: true,
                  text: '[Pesan dihapus oleh moderator guru]',
                }
              : m
          )
        );
      } else if (msg.type === 'chat:error' && typeof msg.error === 'string') {
        setChatWarning(msg.error);
      }
    });

    return () => {
      active = false;
      wsClient.send({ type: 'chat:leave', channelKey });
      unsub();
    };
  }, [channelKey, channelType, privatePeer?.uid, profile?.uid]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!profile) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <MessageSquare className="w-10 h-10 text-emerald-700 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Ruang Obrolan Real-Time PIKIRGOAL
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Masuk dengan akun Google untuk berdiskusi bersama teman sekelas, mencari lawan duel, atau mengirim pesan pribadi dengan aman.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            Masuk dengan Google
          </button>
        </div>
      </main>
    );
  }

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text) return;
    if (channelType === 'private' && !privatePeer) {
      setChatWarning('Pilih pengguna terlebih dahulu untuk pesan pribadi.');
      return;
    }

    setChatWarning(null);
    const msgId = makeSafeId('msg');
    setInputText('');

    wsClient.send({
      type: 'chat:send',
      messageId: msgId,
      channelType,
      channelKey,
      recipientId: channelType === 'private' ? privatePeer?.uid : undefined,
      text,
    });

    try {
      await saveChatMessage({
        id: msgId,
        channelType,
        channelKey,
        senderId: profile.uid,
        senderName: profile.displayName,
        senderRole: profile.role,
        recipientId: channelType === 'private' ? privatePeer?.uid : undefined,
        text,
      });
    } catch (err) {
      setChatWarning(
        err instanceof Error
          ? err.message
          : 'Pesan tidak dapat dikirim (kemungkinan akun sedang di-mute oleh guru).'
      );
    }
  };

  const visibleMessages = messages.filter(
    (m) => !blockedIds.includes(m.senderId)
  );

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
        {/* Left Sidebar: Channels & Users */}
        <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50 p-4 space-y-5">
          <div>
            <h1 className="font-display text-lg font-extrabold text-slate-900">
              Komunitas & Chat
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Terjaga dengan filter kata & moderasi guru.
            </p>
          </div>

          <div className="space-y-1.5">
            {[
              { id: 'global' as const, label: 'Global Chat', icon: Globe },
              {
                id: 'class' as const,
                label: `Chat Kelas (${profile.className || 'Umum'})`,
                icon: Users,
              },
              { id: 'challenge' as const, label: 'Challenge & Duel', icon: Flame },
              { id: 'private' as const, label: 'Pesan Pribadi', icon: Lock },
            ].map((ch) => {
              const Icon = ch.icon;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setChannelType(ch.id)}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                    channelType === ch.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{ch.label}</span>
                </button>
              );
            })}
          </div>

          {channelType === 'private' && (
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <p className="text-[11px] font-bold uppercase text-slate-500">
                Pilih Teman / Guru
              </p>
              <div className="max-h-56 overflow-y-auto space-y-1.5">
                {roster.map((u) => {
                  const isBlocked = blockedIds.includes(u.uid);
                  const isSelected = privatePeer?.uid === u.uid;
                  return (
                    <div
                      key={u.uid}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                        isSelected
                          ? 'bg-emerald-50 border-emerald-500'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setPrivatePeer(u)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="font-bold text-slate-900 truncate">
                          {u.displayName}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {u.role === 'teacher' ? 'Guru' : `Kelas ${u.className || '-'}`}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (isBlocked) {
                            await unblockUserInChat(profile.uid, u.uid);
                            setBlockedIds((prev) =>
                              prev.filter((id) => id !== u.uid)
                            );
                          } else {
                            await blockUserInChat(profile.uid, u.uid);
                            setBlockedIds((prev) => [...prev, u.uid]);
                          }
                        }}
                        title={isBlocked ? 'Buka Blokir' : 'Blokir Pengguna'}
                        className={`text-[11px] font-bold cursor-pointer ${
                          isBlocked ? 'text-emerald-700' : 'text-slate-400 hover:text-red-600'
                        }`}
                      >
                        {isBlocked ? 'Buka' : 'Blokir'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* Right Chat Area */}
        <section className="lg:col-span-8 flex flex-col justify-between">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                {channelType === 'global'
                  ? 'Saluran Global Semua Pemain'
                  : channelType === 'class'
                    ? `Saluran Kelas ${profile.className || 'Umum'}`
                    : channelType === 'challenge'
                      ? 'Saluran Tantangan & Cari Lawan 1v1'
                      : privatePeer
                        ? `Pesan Pribadi dengan ${privatePeer.displayName}`
                        : 'Pilih Penerima Pesan Pribadi'}
              </h2>
            </div>
            {blockedIds.length > 0 && (
              <span className="text-[11px] text-slate-500">
                {blockedIds.length} pengguna diblokir
              </span>
            )}
          </div>

          {/* Messages Stream */}
          <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[420px] bg-slate-50/40">
            {visibleMessages.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Belum ada pesan di saluran ini. Mulai percakapan yang santun dan sportif!
              </div>
            ) : (
              visibleMessages.map((m) => {
                const isMine = m.senderId === profile.uid;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${
                      isMine ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-md rounded-2xl px-4 py-2.5 text-xs space-y-1 border ${
                        m.deleted
                          ? 'bg-slate-100 border-slate-200 text-slate-400 italic'
                          : isMine
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-200 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-[10px] font-bold opacity-85">
                        <span>{m.senderName}</span>
                        {m.senderRole === 'teacher' && (
                          <span className="inline-flex items-center gap-0.5 text-amber-300">
                            <Shield className="w-3 h-3" />
                            Guru
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed break-words">
                        {m.text}
                      </p>
                    </div>

                    {!isMine && !m.deleted && (
                      <div className="flex items-center gap-3 mt-1 px-1 text-[10px] text-slate-400">
                        <button
                          type="button"
                          onClick={() => setReportingMsg(m)}
                          className="hover:text-amber-600 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Flag className="w-3 h-3" />
                          Laporkan
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await blockUserInChat(profile.uid, m.senderId);
                            setBlockedIds((prev) => [...prev, m.senderId]);
                          }}
                          className="hover:text-red-600 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3 h-3" />
                          Blokir
                        </button>
                        {isTeacher && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await softDeleteChatMessage(m.id);
                                wsClient.send({
                                  type: 'chat:moderate',
                                  messageId: m.id,
                                });
                              }}
                              className="text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer font-bold"
                            >
                              <Trash2 className="w-3 h-3" />
                              Hapus
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await muteUserInChat(
                                  m.senderId,
                                  profile.uid,
                                  'Pelanggaran aturan chat'
                                );
                                setChatWarning(
                                  `${m.senderName} telah di-mute oleh moderator guru.`
                                );
                              }}
                              className="text-red-700 hover:underline cursor-pointer font-bold"
                            >
                              Mute
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>

          {chatWarning && (
            <div className="mx-4 mb-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
              {chatWarning}
            </div>
          )}

          {/* Input Form */}
          <form
            onSubmit={handleSend}
            className="p-4 border-t border-slate-200 bg-white flex items-center gap-2.5"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              maxLength={450}
              placeholder="Tulis pesan sopan untuk teman..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
            >
              <Send className="w-4 h-4" />
              Kirim
            </button>
          </form>
        </section>
      </div>

      {/* Report Modal */}
      {reportingMsg && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Laporkan Pesan Tidak Pantas
            </h3>
            <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">
              &quot;{reportingMsg.text}&quot; — oleh{' '}
              <strong>{reportingMsg.senderName}</strong>
            </p>
            <input
              type="text"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Alasan laporan (misal: spam, kata kasar)..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReportingMsg(null);
                  setReportReason('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (reportReason.trim().length < 3) return;
                  await reportChatMessage({
                    reporterId: profile.uid,
                    messageId: reportingMsg.id,
                    reportedUserId: reportingMsg.senderId,
                    reason: reportReason,
                  });
                  setReportingMsg(null);
                  setReportReason('');
                  setChatWarning(
                    'Laporan Anda telah dikirim ke moderator guru.'
                  );
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Kirim Laporan
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
