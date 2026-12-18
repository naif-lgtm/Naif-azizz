(function (global) {
  const DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

  const STR = {
    ar: {
      title: 'لعبة ٢',
      credit: 'صُنعت بواسطة عبدالعزيز نايف الزامل',
      subtitle: 'العب مع أصحابك على الآيباد — حرّك المضرب بإصبعك!',
      level: 'المستوى',
      auto: 'تقدّم تلقائي',
      autoLobby: 'تقدّم تلقائي في التعاون',
      infernoHint: 'المستويات ١٠ إلى ١٥: تحدّي ناري',
      levelAria: 'المستوى من ١ إلى ١٥',
      style: 'أسلوب اللعب',
      challenge: 'تحدّي',
      coop: 'تعاون',
      styleChallenge: 'تحدّي: أول فريق يصل إلى ٥ نقاط يفوز، مع وحوش ومكافآت.',
      styleCoop: 'تعاون: احموا القلوب واهزموا الموجات ثم الزعيم!',
      rocketStyle: 'شكل الصاروخ',
      rocketTilt: 'صاروخ مايل',
      rocketTall: 'صاروخ طويل ونحيف',
      rocketWide: 'صاروخ عريض وقصير',
      cpu: 'صعوبة الكمبيوتر',
      easy: 'سهل',
      medium: 'متوسط',
      hard: 'صعب',
      modes: 'طرق اللعب',
      kicker1: 'أونلاين · رمز ٤ أرقام',
      mode1: 'واحد ضد واحد',
      sub1: '١ ضد ١ مع صديق',
      kicker2: 'أونلاين · ٤ لاعبين',
      mode2: 'اثنان ضد اثنان',
      sub2: 'فريقان، كل لاعب بمضربه',
      kickerCpu: 'لعب فردي',
      modeCpu: 'واحد ضد الكمبيوتر',
      subCpu: '١ ضد الكمبيوتر',
      kicker2cpu: 'أونلاين · لاعبان',
      mode2cpu: 'اثنان ضد الكمبيوتر',
      sub2cpu: '٢ ضد الكمبيوتر',
      back: '⟵ القائمة',
      onlineSub1: 'أنشئ غرفة وأرسل الرمز لأصدقائك',
      onlineSub2: 'تحتاجون ٤ لاعبين. أنشئوا غرفة وشاركوا الرمز.',
      create: 'إنشاء غرفة',
      roomCode: 'رمز الغرفة',
      join: 'انضمام',
      placeholder: '١٢٣٤',
      lobbyTitle: 'غرفة اللعب',
      shareCode: 'أعطِ هذا الرمز لأصدقائك',
      hostPicks: 'اختيارات المضيف',
      lobbyLevelAria: 'مستوى الغرفة',
      readyHost: 'الجميع جاهز! اضغط ابدأ اللعب.',
      readyGuest: 'بانتظار المضيف ليبدأ اللعب.',
      start: 'ابدأ اللعب',
      menu: 'القائمة',
      time: 'الوقت',
      mute: 'كتم الصوت',
      soundOn: 'تشغيل الصوت',
      restart: 'إعادة',
      gameOver: 'انتهت الجولة',
      rematch: 'العب مرة ثانية',
      home: 'القائمة الرئيسية',
      touch: 'حرّك إصبعك يميناً ويساراً لتحريك المضرب',
      homeAria: 'الشاشة الرئيسية',
      onlineAria: 'الدخول إلى غرفة',
      lobbyAria: 'غرفة الانتظار',
      gameAria: 'ساحة اللعب',
      langBtn: '🌐 EN',
      langAria: 'التبديل إلى الإنجليزية',
      hostTag: 'المضيف',
      blueTeam: 'الفريق الأزرق',
      orangeTeam: 'الفريق البرتقالي',
      bossBar: 'شريط طاقة الزعيم',
      shield: 'درع',
      errCreate: 'تعذّر إنشاء الغرفة.',
      errStart: 'تعذّر بدء اللعب.',
      errCode: 'اكتب رمز الغرفة المكوّن من ٤ أرقام.',
      errJoin: 'تعذّر الانضمام.',
      errNoRoom: 'لا توجد غرفة بهذا الرمز.',
      errStarted: 'اللعب بدأ في هذه الغرفة.',
      errFull: 'الغرفة ممتلئة.',
      errRejoin: 'تعذّرت العودة إلى الغرفة.',
      errAway: 'لست داخل غرفة.',
      errHostOnly: 'المضيف فقط يبدأ اللعب.',
      errNeedPlayers: 'ننتظر اكتمال اللاعبين.',
      errClosed: 'أُغلقت الغرفة.',
      errAllLeft: 'خرج جميع اللاعبين.',
      noticeDisconnect: 'انقطع اتصال أحد الأصدقاء. ننتظره قليلاً…',
      noticeResume: 'عاد الصديق! نكمل اللعب.',
      noticeAi: 'أكمل الحاسوب مكان اللاعب الذي خرج.',
      pauseFriend: 'ننتظر عودة الصديق…',
      pauseGeneric: 'اللعب متوقف مؤقتاً',
      nextLevel: 'المستوى التالي! أحسنتم!',
      waitRematch: 'بانتظار موافقة الأصدقاء…',
      winCoopTitle: 'أحسنتم يا أبطال!',
      winCoopText: 'هزمتم الزعيم واحتفلتم بالنصر 🎉',
      loseCoopTitle: 'حاولوا مرة أخرى',
      loseCoopText: 'انتهت القلوب. الزعيم ينتظركم من جديد!',
      winTitle: 'فزتم!',
      winText: 'أول فريق وصل إلى ٥ نقاط. يا سلام!',
      loseTitle: 'انتهت الجولة',
      loseText: 'الفريق الآخر جمع النقاط. العبوا مرة ثانية!',
      timeUp: 'انتهى الوقت.',
    },
    en: {
      title: 'Game 2',
      credit: 'Created by Abdulaziz Naif Alzamil',
      subtitle: 'Play with friends on iPad — slide the paddle with your finger!',
      level: 'Level',
      auto: 'Auto-Next',
      autoLobby: 'Auto-Next in Co-op',
      infernoHint: 'Levels 10–15: Fire Challenge 🔥',
      levelAria: 'Level from 1 to 15',
      style: 'Game Mode',
      challenge: 'Challenge',
      coop: 'Co-op',
      styleChallenge: 'Challenge: first team to 5 points wins, with monsters and treats!',
      styleCoop: 'Co-op: guard your hearts, clear the waves, then beat the boss!',
      rocketStyle: 'Rocket Style',
      rocketTilt: 'Tilted Rocket',
      rocketTall: 'Tall & Slim',
      rocketWide: 'Wide & Short',
      cpu: 'Computer Level',
      easy: 'Easy',
      medium: 'Medium',
      hard: 'Hard',
      modes: 'Ways to play',
      kicker1: 'Online · 4-digit code',
      mode1: '1 vs 1',
      sub1: '1 vs 1 with a friend',
      kicker2: 'Online · 4 players',
      mode2: '2 vs 2',
      sub2: 'Two teams, each kid has a paddle',
      kickerCpu: 'Solo play',
      modeCpu: '1 vs Computer',
      subCpu: '1 vs the computer',
      kicker2cpu: 'Online · 2 players',
      mode2cpu: '2 vs Computer',
      sub2cpu: '2 vs the computer',
      back: '← Menu',
      onlineSub1: 'Make a room and share the code with friends',
      onlineSub2: 'You need 4 players. Make a room and share the code.',
      create: 'Create Room',
      roomCode: 'Room code',
      join: 'Join',
      placeholder: '1234',
      lobbyTitle: 'Game Room',
      shareCode: 'Give this code to your friends',
      hostPicks: 'Host picks',
      lobbyLevelAria: 'Room level',
      readyHost: 'Everyone is here! Tap Start.',
      readyGuest: 'Waiting for the host to start.',
      start: 'Start',
      menu: 'Menu',
      time: 'Time',
      mute: 'Mute sound',
      soundOn: 'Sound on',
      restart: 'Restart',
      gameOver: 'Round over',
      rematch: 'Play again',
      home: 'Home',
      touch: 'Slide your finger left & right to move the paddle',
      homeAria: 'Home screen',
      onlineAria: 'Join a room',
      lobbyAria: 'Waiting room',
      gameAria: 'Play court',
      langBtn: '🌐 عربي',
      langAria: 'Switch to Arabic',
      hostTag: 'Host',
      blueTeam: 'Blue team',
      orangeTeam: 'Orange team',
      bossBar: 'Boss Energy',
      shield: 'Shield',
      errCreate: "Couldn't make the room.",
      errStart: "Couldn't start the game.",
      errCode: 'Type the 4-digit room code.',
      errJoin: "Couldn't join.",
      errNoRoom: 'No room with that code.',
      errStarted: 'This room already started.',
      errFull: 'This room is full.',
      errRejoin: "Couldn't get back in.",
      errAway: "You're not in a room.",
      errHostOnly: 'Only the host can start.',
      errNeedPlayers: 'Waiting for more players.',
      errClosed: 'The room closed.',
      errAllLeft: 'Everyone left.',
      noticeDisconnect: "A friend disconnected. We'll wait a moment…",
      noticeResume: "Your friend is back! Let's play.",
      noticeAi: 'The computer took the open spot.',
      pauseFriend: 'Waiting for your friend to come back…',
      pauseGeneric: 'Game paused',
      nextLevel: 'Next level! Nice work!',
      waitRematch: 'Waiting for friends to say yes…',
      winCoopTitle: 'You did it, heroes!',
      winCoopText: 'You beat the boss! Time to cheer 🎉',
      loseCoopTitle: 'Try again',
      loseCoopText: 'Hearts are gone. The boss is waiting!',
      winTitle: 'You win!',
      winText: 'First team to 5 points. Yay!',
      loseTitle: 'Round over',
      loseText: 'The other team got the points. Play again!',
      timeUp: "Time's up.",
    },
  };

  const SERVER = {
    'تعذّر إنشاء الغرفة.': 'errCreate',
    'تعذّر بدء اللعب.': 'errStart',
    'اكتب رمز الغرفة المكوّن من ٤ أرقام.': 'errCode',
    'تعذّر الانضمام.': 'errJoin',
    'لا توجد غرفة بهذا الرمز.': 'errNoRoom',
    'اللعب بدأ في هذه الغرفة.': 'errStarted',
    'الغرفة ممتلئة.': 'errFull',
    'تعذّرت العودة إلى الغرفة.': 'errRejoin',
    'لست داخل غرفة.': 'errAway',
    'المضيف فقط يبدأ اللعب.': 'errHostOnly',
    'ننتظر اكتمال اللاعبين.': 'errNeedPlayers',
    'أُغلقت الغرفة.': 'errClosed',
    'خرج جميع اللاعبين.': 'errAllLeft',
    'انقطع اتصال أحد الأصدقاء. ننتظره قليلاً…': 'noticeDisconnect',
    'عاد الصديق! نكمل اللعب.': 'noticeResume',
    'أكمل الحاسوب مكان اللاعب الذي خرج.': 'noticeAi',
    'ننتظر عودة الصديق…': 'pauseFriend',
    'اللعب متوقف مؤقتاً': 'pauseGeneric',
    'المستوى التالي! أحسنتم!': 'nextLevel',
    'بانتظار موافقة الأصدقاء…': 'waitRematch',
  };

  let lang = 'ar';

  function readStored() {
    try {
      return localStorage.getItem('aziz-lang') === 'en' ? 'en' : 'ar';
    } catch (_err) {
      return 'ar';
    }
  }

  function num(n) {
    const text = String(n);
    if (lang !== 'ar') return text;
    return text.replace(/\d/g, (d) => DIGITS[d] || d);
  }

  function t(key) {
    const pack = STR[lang] || STR.ar;
    return pack[key] != null ? pack[key] : STR.ar[key];
  }

  function levelLabel(n) {
    return lang === 'en' ? `Level ${n}` : `المستوى ${num(n)}`;
  }

  function infernoAria(n) {
    return lang === 'en' ? `Level ${n} Fire Challenge` : `المستوى ${num(n)} تحدّي ناري`;
  }

  function playerName(name) {
    const match = String(name || '').match(/^لاعب\s+(\d+)$/);
    if (!match) return name || '';
    return lang === 'en' ? `Player ${match[1]}` : name;
  }

  function trMessage(msg) {
    if (!msg) return '';
    if (lang === 'ar') return msg;
    const key = SERVER[msg];
    if (key) return t(key);
    return playerName(msg);
  }

  function comboText(n) {
    return lang === 'en' ? `Combo ${n}` : `كومبو ${num(n)}`;
  }

  function waitText(have, need) {
    return lang === 'en'
      ? `Waiting for friends… ${have} / ${need}`
      : `بانتظار الأصدقاء… ${num(have)} / ${num(need)}`;
  }

  function apply() {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'en' ? 'ltr' : 'rtl';
    document.title = t('title');
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const key = el.dataset.i18nAria;
      if (key === 'inferno') {
        const n = Number(el.dataset.level || el.dataset.lobbyLevel || 1);
        el.setAttribute('aria-label', infernoAria(n));
        return;
      }
      el.setAttribute('aria-label', t(key));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder));
    });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      el.setAttribute('title', t(el.dataset.i18nTitle));
    });
    document.querySelectorAll('.lvl-num').forEach((el) => {
      const btn = el.closest('[data-level], [data-lobby-level]');
      if (!btn) return;
      const n = btn.dataset.level || btn.dataset.lobbyLevel;
      el.textContent = num(n);
    });
  }

  function set(next) {
    lang = next === 'en' ? 'en' : 'ar';
    try {
      localStorage.setItem('aziz-lang', lang);
    } catch (_err) {
      /* private mode */
    }
    apply();
    return lang;
  }

  function toggle() {
    return set(lang === 'en' ? 'ar' : 'en');
  }

  lang = readStored();

  global.GameI18n = {
    lang: () => lang,
    t,
    num,
    set,
    toggle,
    apply,
    trMessage,
    levelLabel,
    playerName,
    comboText,
    waitText,
  };
})(window);
