import { onAuthStateChanged, User } from 'firebase/auth';
import { Bell, Play, Sparkles, Volume2, VolumeX } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { BottomNavigation } from './components/BottomNavigation/BottomNavigation';
import { DuoLogo } from './components/DuoLogo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PlayTogetherModal } from './components/Modal/PlayTogetherModal';
import { PlayerAvatar } from './components/PlayerAvatar/PlayerAvatar';
import { GAMES_CATALOG, getGameMeta } from './data/gamesCatalog';
import { computeIslandLevelFromXp, IslandDecoration } from './data/islandCatalog';
import { buildInitialOnlineGameState, GameLauncher } from './games/GameLauncher';
import { createOnlineUnoRoom, joinOnlineUnoRoom } from './games/uno/UnoService';
import { UnoPublicState } from './games/uno/UnoRules';
import { ActivityPage } from './pages/Activity/ActivityPage';
import { GamesPage } from './pages/Games/GamesPage';
import { HomePage } from './pages/Home/HomePage';
import { IslandPage } from './pages/Island/IslandPage';
import { AuthPage } from './pages/Login/AuthPage';
import { ProfilePage } from './pages/Profile/ProfilePage';
import {
  claimDailyReward,
  subscribeRecentDailyHistory,
  subscribeTodayActivity,
  submitDailyQuestionAnswer,
} from './services/activity/activityService';
import { audioEngine } from './services/audio/audioEngine';
import {
  ensurePrivateEmailDoc,
  fetchUserProfile,
  logoutUser,
  updateUserProfile,
} from './services/authentication/authService';
import { auth, isQuotaExceededError, testConnection } from './services/firebase/config';
import { togglePlacedDecoration, unlockIslandDecoration } from './services/island/islandService';
import {
  createGameRoom,
  fetchRoomById,
  joinGameRoom,
  subscribeCoupleRooms,
  subscribeMatchHistory,
} from './services/multiplayer/multiplayerService';
import {
  resolveEffectivePresenceStatus,
  subscribeCouplePresence,
  updateMyPresence,
} from './services/presence/presenceService';
import {
  createCoupleRoom,
  joinCoupleByCode,
  regenerateInviteCode,
  revokeInviteCode,
  subscribeCouple,
  subscribePartnerProfile,
} from './services/room/coupleService';
import {
  appendLocalMatchHistory,
  loadLocalMatchHistory,
  loadLocalSandbox,
  loadPreferences,
  saveLocalSandbox,
  savePreferences,
} from './services/storage/localCache';
import {
  AppNotification,
  CoupleRoom,
  DailyActivity,
  GameId,
  GameRoom,
  LocalPreferences,
  MatchRecord,
  NavTab,
  PlayMode,
  PresenceState,
  UserProfile,
} from './types/duo';

interface ActiveGameSession {
  gameId: GameId;
  mode: PlayMode;
  roomId?: string;
}

const GUEST_USER: UserProfile = {
  uid: 'local_guest',
  nickname: 'Kamu',
  avatarId: 'peach-fox',
  color: '#FF7F6B',
  partnerName: 'Pasangan',
  totalGames: 0,
  totalWins: 0,
  unoWins: 0,
  ludoWins: 0,
};

function DuoMainApp() {
  const [authLoading, setAuthLoading] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isGuestMode, setIsGuestMode] = useState(false);

  const [couple, setCouple] = useState<CoupleRoom | null>(null);
  const [partner, setPartner] = useState<UserProfile | null>(null);
  const [presenceMap, setPresenceMap] = useState<Record<string, PresenceState>>({});
  const [todayActivity, setTodayActivity] = useState<DailyActivity | null>(null);
  const [dailyHistory, setDailyHistory] = useState<DailyActivity[]>([]);
  const [activeRooms, setActiveRooms] = useState<GameRoom[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);

  const [prefs, setPrefs] = useState<LocalPreferences>(() => loadPreferences());
  const [activeTab, setActiveTab] = useState<NavTab>(() => loadPreferences().lastActiveTab);
  const [playModalOpen, setPlayModalOpen] = useState(false);
  const [activeGame, setActiveGame] = useState<ActiveGameSession | null>(() => {
    try {
      const raw = sessionStorage.getItem('duo_active_game');
      return raw ? (JSON.parse(raw) as ActiveGameSession) : null;
    } catch {
      return null;
    }
  });
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [quotaBanner, setQuotaBanner] = useState<string | null>(null);
  const seenWaitingRoomsRef = useRef<Set<string>>(new Set());

  // Local cache fallback state for Same-Device / offline sandbox
  const [localSandbox, setLocalSandbox] = useState(() => loadLocalSandbox());
  const [localHistory, setLocalHistory] = useState(() => loadLocalMatchHistory());

  useEffect(() => {
    try {
      if (activeGame && activeGame.mode === 'online' && activeGame.roomId) {
        sessionStorage.setItem('duo_active_game', JSON.stringify(activeGame));
      } else {
        sessionStorage.removeItem('duo_active_game');
      }
    } catch {
      // ignore storage errors
    }
  }, [activeGame]);

  const pushNotif = (title: string, message: string, type: AppNotification['type'] = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setNotifications((prev) => [{ id, title, message, type, createdAt: Date.now() }, ...prev].slice(0, 3));
    window.setTimeout(() => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    }, 4500);
  };

  // Sync audio engine with saved preferences
  useEffect(() => {
    audioEngine.setSoundEnabled(prefs.soundEnabled);
    audioEngine.setMusicEnabled(prefs.musicEnabled);
  }, [prefs.soundEnabled, prefs.musicEnabled]);

  // Initial Firestore connectivity verification
  useEffect(() => {
    testConnection();
  }, []);

  // Auth listener
  useEffect(() => {
    return onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUserProfile(null);
        setCouple(null);
        setPartner(null);
        setAuthLoading(false);
        return;
      }

      if (!fbUser.emailVerified) {
        setAuthLoading(false);
        return;
      }

      try {
        const profile = await fetchUserProfile(fbUser.uid);
        if (profile) {
          await ensurePrivateEmailDoc(fbUser);
        }
        setUserProfile(profile);
        setIsGuestMode(false);
      } catch (err) {
        if (isQuotaExceededError(err)) {
          setQuotaBanner('Kuota gratis Firestore hari ini penuh. Mode online sementara dihentikan.');
        }
      } finally {
        setAuthLoading(false);
      }
    });
  }, []);

  // Couple & Partner listeners
  useEffect(() => {
    if (!userProfile?.coupleId) {
      setCouple(null);
      setPartner(null);
      return;
    }
    const unsubCouple = subscribeCouple(userProfile.coupleId, (cpl) => {
      setCouple(cpl);
    });
    return () => unsubCouple();
  }, [userProfile?.coupleId]);

  useEffect(() => {
    if (!couple || !userProfile) return;
    const partnerUid = couple.memberIds.find((id) => id !== userProfile.uid);
    if (!partnerUid) {
      setPartner(null);
      return;
    }
    return subscribePartnerProfile(partnerUid, (p) => setPartner(p));
  }, [couple, userProfile]);

  // Presence, Daily, Matches, Active Rooms listeners
  useEffect(() => {
    if (!couple || !userProfile) return;
    const unsubPresence = subscribeCouplePresence(couple.coupleId, setPresenceMap);
    const unsubDaily = subscribeTodayActivity(couple.coupleId, setTodayActivity);
    const unsubHistory = subscribeRecentDailyHistory(couple.coupleId, setDailyHistory);
    const unsubMatches = subscribeMatchHistory(couple.coupleId, setMatches);
    const unsubRooms = subscribeCoupleRooms(userProfile.uid, (rooms) => {
      setActiveRooms(rooms);
      for (const r of rooms) {
        if (
          r.status === 'waiting' &&
          r.hostUid !== userProfile.uid &&
          !seenWaitingRoomsRef.current.has(r.roomId)
        ) {
          seenWaitingRoomsRef.current.add(r.roomId);
          const gameLabel = GAMES_CATALOG.find((g) => g.id === r.gameId)?.name || r.gameId;
          audioEngine.playReward();
          pushNotif('Pasangan Membuka Room!', `Yuk gabung main ${gameLabel} (${r.roomId})`, 'invite');
        }
      }
    });

    return () => {
      unsubPresence();
      unsubDaily();
      unsubHistory();
      unsubMatches();
      unsubRooms();
    };
  }, [couple, userProfile]);

  // Presence heartbeat & visibility updates
  useEffect(() => {
    if (!couple || !userProfile) return;
    const sendPresence = (status: PresenceState['status']) => {
      updateMyPresence(couple.coupleId, userProfile.uid, {
        status: activeGame ? 'playing' : status,
        currentPage: activeTab,
        activeGame: activeGame ? getGameMeta(activeGame.gameId).name : undefined,
        activeRoomId: activeGame?.roomId,
      }).catch(() => {});
    };

    sendPresence('online');
    const interval = window.setInterval(() => sendPresence(document.hidden ? 'away' : 'online'), 35_000);
    const onVisibility = () => sendPresence(document.hidden ? 'away' : 'online');
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [couple, userProfile, activeTab, activeGame]);

  const handleUpdatePrefs = (next: Partial<LocalPreferences>) => {
    const merged = savePreferences(next);
    setPrefs(merged);
  };

  const handleNavigate = (tab: NavTab) => {
    setActiveTab(tab);
    handleUpdatePrefs({ lastActiveTab: tab });
  };

  const handleStartGame = async (gameId: GameId, mode: PlayMode, explicitRoomId?: string) => {
    const activeUser = userProfile || GUEST_USER;
    if (mode === 'same_device' || !couple || isGuestMode) {
      setActiveGame({ gameId, mode: 'same_device' });
      return;
    }

    if (explicitRoomId) {
      setActiveGame({ gameId, mode: 'online', roomId: explicitRoomId });
      return;
    }

    // Create online Firestore room
    try {
      let roomId: string;
      const partnerUid = couple.memberIds.find((id) => id !== activeUser.uid) || 'pending_partner';
      if (gameId === 'uno') {
        roomId = await createOnlineUnoRoom(couple, activeUser.uid);
      } else {
        const initState = buildInitialOnlineGameState(gameId, activeUser.uid, partnerUid);
        const created = await createGameRoom(couple, activeUser.uid, gameId, initState);
        roomId = created.roomId;
      }
      pushNotif('Room Dibuat', `Kode room ${roomId} siap dimainkan!`, 'invite');
      setActiveGame({ gameId, mode: 'online', roomId });
    } catch (err) {
      pushNotif('Gagal Membuat Room', err instanceof Error ? err.message : 'Coba lagi.', 'info');
    }
  };

  const handleJoinRoom = async (room: GameRoom) => {
    const activeUser = userProfile || GUEST_USER;
    try {
      if (!room.playerIds.includes(activeUser.uid)) {
        if (room.gameId === 'uno') {
          await joinOnlineUnoRoom(room as GameRoom<UnoPublicState>, activeUser.uid);
        } else {
          await joinGameRoom(room, activeUser.uid);
        }
      }
      setActiveGame({ gameId: room.gameId, mode: 'online', roomId: room.roomId });
    } catch (err) {
      pushNotif('Gagal Bergabung', err instanceof Error ? err.message : 'Room tidak tersedia.', 'info');
      throw err;
    }
  };

  const handleJoinByCode = async (roomCode: string) => {
    const activeUser = userProfile || GUEST_USER;
    const room = await fetchRoomById(roomCode);
    if (!room) {
      throw new Error('Kode room tidak ditemukan. Periksa kembali kodenya.');
    }
    if (room.status === 'finished') {
      throw new Error('Room ini sudah selesai atau dibatalkan.');
    }
    if (!room.playerIds.includes(activeUser.uid) && room.status !== 'waiting') {
      throw new Error('Room sedang dimainkan oleh pemain lain.');
    }
    await handleJoinRoom(room);
  };

  const handleLocalMatchEnd = (gameId: GameId, winnerName: string, scores: Record<string, number>) => {
    const meta = getGameMeta(gameId);
    const updatedHist = appendLocalMatchHistory({
      id: `loc_${Date.now()}`,
      gameId,
      gameName: meta.name,
      winnerName,
      playedAt: new Date().toISOString(),
      scores,
    });
    setLocalHistory(updatedHist);
    const nextSandbox = saveLocalSandbox({
      coins: localSandbox.coins + 20,
      islandXp: localSandbox.islandXp + 15,
    });
    setLocalSandbox(nextSandbox);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#FFF9F2] flex flex-col items-center justify-center p-6">
        <DuoLogo size={48} />
        <p className="text-sm text-[#6E5F74] mt-3">Memuat Our Little World...</p>
      </div>
    );
  }

  if (!isGuestMode && (!firebaseUser || !firebaseUser.emailVerified || !userProfile)) {
    return (
      <AuthPage
        pendingFirebaseUser={firebaseUser}
        needsVerification={Boolean(firebaseUser && !firebaseUser.emailVerified)}
        onProfileReady={(profile) => setUserProfile(profile)}
        onEnterLocalGuest={() => setIsGuestMode(true)}
      />
    );
  }

  const effectiveUser = userProfile || GUEST_USER;
  const partnerUid = couple?.memberIds.find((id) => id !== effectiveUser.uid);
  const partnerPresence = partnerUid ? presenceMap[partnerUid] : undefined;
  const partnerStatusInfo = resolveEffectivePresenceStatus(partnerPresence);

  const combinedMatches: MatchRecord[] =
    matches.length > 0
      ? matches
      : localHistory.map((h) => ({
          matchId: h.id,
          gameId: h.gameId as GameId,
          gameName: h.gameName,
          winnerUid: '',
          winnerName: h.winnerName,
          scores: h.scores,
        }));

  const localIslandLevel = computeIslandLevelFromXp(localSandbox.islandXp);

  return (
    <div className="min-h-screen bg-[#FFF9F2] text-[#2B2130] pb-24 md:pb-10">
      {/* Desktop 3-Zone Top Bar & Mobile Compact Header */}
      <header className="sticky top-0 z-30 bg-[#FFF9F2]/92 backdrop-blur-md border-b border-[#2B2130]/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => {
              setActiveGame(null);
              handleNavigate('home');
            }}
            className="whitespace-nowrap shrink-0 focus:outline-none"
          >
            <DuoLogo size={32} />
          </button>

          {/* Zone 2: Desktop Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#6E5F74]">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'games', label: 'Games' },
                { id: 'island', label: 'Island' },
                { id: 'activity', label: 'Activity' },
                { id: 'profile', label: 'Profile' },
              ] as { id: NavTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveGame(null);
                  handleNavigate(item.id);
                }}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeTab === item.id && !activeGame
                    ? 'text-[#2B2130] border-[#FF7F6B]'
                    : 'border-transparent hover:text-[#2B2130]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action / Compact User */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white border border-[#2B2130]/10 flex items-center justify-center text-[#6E5F74] hover:text-[#2B2130]"
              aria-label="Toggle suara"
            >
              {prefs.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setPlayModalOpen(true)}
              className="hidden sm:inline-flex min-h-[40px] px-4 py-2 rounded-xl bg-[#FF7F6B] hover:bg-[#E8624D] text-white font-display font-bold text-xs items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play Together</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveGame(null);
                handleNavigate('profile');
              }}
              className="md:hidden flex items-center gap-2 shrink-0"
              aria-label="Profil"
            >
              <PlayerAvatar
                avatarId={effectiveUser.avatarId}
                nickname={effectiveUser.nickname}
                size="sm"
                presenceStatus={partnerStatusInfo.status}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Quota Warning if any */}
      {quotaBanner && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-3">
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
            {quotaBanner}
          </div>
        </div>
      )}

      {/* In-App Notifications Toast Stack */}
      {notifications.length > 0 && (
        <div className="fixed top-18 right-4 z-50 space-y-2 max-w-xs w-full pointer-events-none">
          {notifications.map((n) => (
            <div
              key={n.id}
              className="pointer-events-auto bg-white rounded-2xl p-3.5 shadow-lg border border-[#FF7F6B]/30 flex items-start gap-2.5"
            >
              <Bell className="w-4 h-4 text-[#FF7F6B] shrink-0 mt-0.5" />
              <div>
                <div className="font-display font-bold text-xs text-[#2B2130]">{n.title}</div>
                <div className="text-xs text-[#6E5F74]">{n.message}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Global Active Partner Room Invite / Reconnect Banner */}
      {!activeGame && activeRooms.length > 0 && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-3">
          <div className="p-3.5 rounded-2xl bg-[#FFE2CE] border border-[#FF7F6B]/35 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="w-5 h-5 text-[#E8624D] shrink-0" />
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-[#2B2130] truncate">
                  {activeRooms[0].status === 'waiting' && activeRooms[0].hostUid !== effectiveUser.uid
                    ? `${partner?.nickname || 'Pasangan'} menunggu di ${GAMES_CATALOG.find((g) => g.id === activeRooms[0].gameId)?.name || activeRooms[0].gameId}`
                    : `Room Aktif: ${GAMES_CATALOG.find((g) => g.id === activeRooms[0].gameId)?.name || activeRooms[0].gameId}`}
                </div>
                <div className="text-xs font-mono text-[#6E5F74]">
                  {activeRooms[0].roomId} · {activeRooms[0].status === 'waiting' ? 'Siap bergabung' : 'Sedang berlangsung'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleJoinRoom(activeRooms[0])}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FF7F6B] hover:bg-[#E8624D] text-white font-display font-bold text-xs whitespace-nowrap shrink-0"
            >
              {activeRooms[0].playerIds.includes(effectiveUser.uid) ? 'Lanjutkan Main →' : 'Gabung Sekarang →'}
            </button>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7">
        {activeGame ? (
          <GameLauncher
            gameId={activeGame.gameId}
            mode={activeGame.mode}
            roomId={activeGame.roomId}
            user={effectiveUser}
            partner={partner}
            couple={couple}
            onExit={() => setActiveGame(null)}
            onLocalMatchEnd={handleLocalMatchEnd}
          />
        ) : (
          <>
            {activeTab === 'home' && (
              <HomePage
                user={effectiveUser}
                partner={partner}
                couple={couple}
                isGuestMode={isGuestMode}
                partnerPresence={partnerPresence}
                todayActivity={todayActivity}
                activeRooms={activeRooms}
                recentMatches={combinedMatches}
                localCoins={localSandbox.coins}
                localIslandLevel={localIslandLevel}
                localStreak={localSandbox.streakCount}
                onOpenPlayTogether={() => setPlayModalOpen(true)}
                onStartGame={handleStartGame}
                onJoinRoom={handleJoinRoom}
                onNavigate={handleNavigate}
                onCreateCouple={async () => {
                  const created = await createCoupleRoom(effectiveUser);
                  setUserProfile({ ...effectiveUser, coupleId: created.coupleId });
                  setCouple(created);
                  pushNotif('Couple Room Siap!', `Kirim kode ${created.inviteCode} ke pasanganmu.`, 'partner');
                }}
                onJoinCouple={async (code) => {
                  const res = await joinCoupleByCode(effectiveUser, code);
                  setUserProfile({ ...effectiveUser, coupleId: res.coupleId });
                  pushNotif('Terhubung!', `Kamu resmi berpasangan dengan ${res.ownerNickname}!`, 'partner');
                }}
              />
            )}

            {activeTab === 'games' && (
              <GamesPage
                couple={couple}
                activeRooms={activeRooms}
                onStartGame={handleStartGame}
                onJoinRoom={handleJoinRoom}
              />
            )}

            {activeTab === 'island' && (
              <IslandPage
                couple={couple}
                localState={localSandbox}
                onUnlockDecoration={async (deco: IslandDecoration) => {
                  if (couple) {
                    await unlockIslandDecoration(couple, deco);
                  } else {
                    if (localSandbox.coins < deco.costCoins) throw new Error(`Butuh ${deco.costCoins} koin.`);
                    const next = saveLocalSandbox({
                      coins: localSandbox.coins - deco.costCoins,
                      islandXp: localSandbox.islandXp + 20,
                      unlockedDecorations: [...localSandbox.unlockedDecorations, deco.id],
                      placedDecorations: [...localSandbox.placedDecorations, deco.id],
                    });
                    setLocalSandbox(next);
                  }
                }}
                onTogglePlacement={async (decoId: string) => {
                  if (couple) {
                    await togglePlacedDecoration(couple, decoId);
                  } else {
                    const placed = localSandbox.placedDecorations.includes(decoId)
                      ? localSandbox.placedDecorations.filter((id) => id !== decoId)
                      : [...localSandbox.placedDecorations, decoId];
                    setLocalSandbox(saveLocalSandbox({ placedDecorations: placed }));
                  }
                }}
              />
            )}

            {activeTab === 'activity' && (
              <ActivityPage
                user={effectiveUser}
                partner={partner}
                couple={couple}
                todayActivity={todayActivity}
                dailyHistory={dailyHistory}
                localStreak={localSandbox.streakCount}
                localDailyAnswers={localSandbox.dailyAnswers}
                onSubmitAnswer={async (ans) => {
                  if (couple) {
                    await submitDailyQuestionAnswer(couple, effectiveUser.uid, ans, todayActivity);
                  } else {
                    setLocalSandbox(
                      saveLocalSandbox({
                        dailyAnswers: { ...localSandbox.dailyAnswers, [effectiveUser.uid]: ans },
                      })
                    );
                  }
                }}
                onClaimReward={async () => {
                  if (couple) {
                    await claimDailyReward(couple, effectiveUser.uid, todayActivity);
                  } else {
                    setLocalSandbox(
                      saveLocalSandbox({
                        coins: localSandbox.coins + 45,
                        islandXp: localSandbox.islandXp + 30,
                        streakCount: localSandbox.streakCount + 1,
                      })
                    );
                  }
                }}
              />
            )}

            {activeTab === 'profile' && (
              <ProfilePage
                user={effectiveUser}
                partner={partner}
                couple={couple}
                isGuestMode={isGuestMode}
                matches={combinedMatches}
                prefs={prefs}
                onUpdatePrefs={handleUpdatePrefs}
                onUpdateProfile={async (updates) => {
                  if (!isGuestMode && userProfile) {
                    await updateUserProfile(userProfile.uid, updates);
                    setUserProfile({ ...userProfile, ...updates });
                  }
                }}
                onRegenerateInvite={async () => {
                  if (couple) {
                    const code = await regenerateInviteCode(couple, effectiveUser.nickname);
                    pushNotif('Kode Diperbarui', `Kode baru: ${code}`, 'invite');
                  }
                }}
                onRevokeInvite={async () => {
                  if (couple) {
                    await revokeInviteCode(couple);
                    pushNotif('Undangan Dibatalkan', 'Kode undangan lama dinonaktifkan.', 'info');
                  }
                }}
                onLogout={async () => {
                  setActiveGame(null);
                  if (isGuestMode) {
                    setIsGuestMode(false);
                  } else {
                    await logoutUser();
                  }
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      {!activeGame && <BottomNavigation activeTab={activeTab} onSelect={handleNavigate} />}

      {/* Play Together Modal */}
      <PlayTogetherModal
        open={playModalOpen}
        hasCouple={Boolean(couple && !isGuestMode)}
        activeRooms={activeRooms}
        onClose={() => setPlayModalOpen(false)}
        onStartGame={handleStartGame}
        onJoinExistingRoom={handleJoinRoom}
        onJoinByCode={handleJoinByCode}
        onGoCoupleSetup={() => {
          setPlayModalOpen(false);
          handleNavigate('home');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DuoMainApp />
    </ErrorBoundary>
  );
}
