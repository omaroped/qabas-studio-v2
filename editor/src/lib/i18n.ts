'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Interface language (English / العربية). Only the studio's own interface changes:
// the post on the canvas is never translated or mirrored.
// t('English text', { n: 3 }) → Arabic when the interface is Arabic; unknown strings fall back to English.

export type Lang = 'en' | 'ar';
export const useLang = create<{ lang: Lang; setLang: (l: Lang) => void }>()(
  persist((set) => ({ lang: 'en', setLang: (lang) => set({ lang }) }), { name: 'qabas-lang' }),
);

const AR: Record<string, string> = {
  'Workspace': 'مساحة العمل', 'Library': 'المكتبة', 'Canvas': 'اللوحة', 'Settings': 'الإعدادات', 'Post editor': 'محرر المنشورات',
  'Focus on canvas': 'التركيز على اللوحة', 'Opening your studio…': 'جارٍ فتح الاستوديو…',
  'Could not open your library': 'تعذر فتح المكتبة', 'Try again': 'حاول مجددًا',
  'Your saved files are safe. Check the studio server and try again.': 'ملفاتك المحفوظة آمنة. تحقق من تشغيل الاستوديو وحاول مجددًا.',
  'This post changed elsewhere': 'تغيّر هذا المنشور في نافذة أخرى', 'Your changes are waiting to save': 'تعديلاتك تنتظر الحفظ',
  'Download a recovery copy before reloading. The newer saved post has been kept.': 'نزّل نسخة استرداد قبل إعادة التحميل. احتُفظ بالنسخة الأحدث من المنشور.',
  'Keep this tab open. We will retry automatically, or you can retry now.': 'أبقِ هذه النافذة مفتوحة. سنحاول الحفظ تلقائيًا، أو يمكنك المحاولة الآن.',
  'Retry save': 'إعادة الحفظ', 'Recovery copy': 'نسخة استرداد',
  'The post changed during export. Please export again.': 'تغيّر المنشور أثناء التصدير. أعد التصدير.',

  // top bar
  'Format': 'المقاس', 'Feed': 'منشور', 'Grid': 'شبكة', 'Square': 'مربع', 'Story': 'ستوري', 'Reel': 'ريلز',
  'Feed 4:5': 'منشور 4:5', 'Grid 3:4': 'شبكة 3:4', 'Square 1:1': 'مربع 1:1', 'Story 9:16': 'ستوري 9:16', 'Reel 9:16': 'ريلز 9:16', 'Profile picture': 'صورة الحساب', '{name}: can hardly be seen — its colour is almost the same as what is behind it ({c}:1).': '{name}: لا يكاد يُرى — لونه قريب جدًا مما خلفه ({c}:1).', 'Avatar': 'صورة الحساب', '{name}: goes outside the circle — Instagram shows profile pictures round.': '{name}: يخرج عن الدائرة — إنستغرام يعرض صورة الحساب دائرية.',
  'Add element': 'إضافة عنصر', 'Undo (Ctrl+Z)': 'تراجع (Ctrl+Z)', 'Redo (Ctrl+Shift+Z)': 'إعادة (Ctrl+Shift+Z)',
  'Toggle safe-area overlay': 'إظهار المنطقة الآمنة', 'Keyboard shortcuts (?)': 'اختصارات لوحة المفاتيح (?)',
  'Fit': 'ملاءمة', 'Export size': 'حجم التصدير', 'Export PNG': 'تصدير PNG', 'Rendering…': 'جارٍ التصدير…',
  'Export blocked': 'التصدير متوقف', 'Export failed': 'فشل التصدير', 'Exported': 'تم التصدير',
  '{n} problem(s) to fix first — see the list on the left.': 'أصلح المشكلات أولًا ({n}) — انظر القائمة.',
  'Saved {file} to data/exports': 'حُفظ {file} في data/exports',
  'Interface language': 'لغة الواجهة',
  // save / QA badge
  'Saved': 'محفوظ', 'Saving…': 'جارٍ الحفظ…', 'Not saved': 'لم يُحفظ', 'Ready': 'جاهز',
  '{n} problem(s)': 'مشكلات: {n}', '{n} note(s)': 'ملاحظات: {n}',
  'No problems. Ready to export.': 'لا مشكلات. جاهز للتصدير.',
  // rail + panels
  'Posts': 'المنشورات', 'Styles': 'الأنماط', 'Quotes': 'الاقتباسات', 'Profile look (presets)': 'مظهر الحساب (القوالب)', 'Layers': 'الطبقات', 'Render': 'التصدير',
  'New': 'جديد', '{n} document(s)': 'عدد المنشورات: {n}', 'Duplicate post': 'تكرار المنشور', 'Delete post': 'حذف المنشور',
  'No posts yet. Click "New" to start.': 'لا منشورات بعد. اضغط «جديد» للبدء.',
  '{n} reference-inspired presets': '{n} نمطًا مستوحى من المراجع', 'ref': 'مرجع',
  'Profile look': 'مظهر الحساب', 'Palette + fonts + texture for {a} of {b} posts': 'ألوان + خطوط + ملمس لـ {a} من {b} منشورًا',
  'Active': 'مفعّل', 'Style colours': 'ألوان النمط', 'Each post keeps the colours of its style.': 'يحتفظ كل منشور بألوان نمطه.',
  'A post can keep its own look: select nothing on the canvas and choose it under': 'يمكن لمنشور أن يحتفظ بمظهره الخاص: لا تحدد شيئًا على اللوحة واختره من',
  'on the right.': 'في لوحة الإعدادات.',
  'Profile grid': 'شبكة الحساب', '{n} posts · newest first · 3:4 tiles as Instagram shows them': '{n} منشورًا · الأحدث أولًا · مربعات 3:4 كما يعرضها إنستغرام', 'Close': 'إغلاق',
  'Export to PNG': 'تصدير إلى PNG', 'Preview': 'معاينة', 'Export': 'التصدير', 'Last export': 'آخر تصدير',
  'Export blocked until the problems above are fixed — or choose Export anyway.': 'التصدير متوقف حتى تُصلح المشكلات أعلاه — أو اختر «تصدير على أي حال».',
  'Export anyway': 'تصدير على أي حال', 'Decoration mark': 'زخرفة',
  'Saved to data/exports on your computer and downloaded. Exports are blocked while QA finds problems.': 'يُحفظ في data/exports على جهازك ويُنزَّل. التصدير متوقف ما دام الفحص يجد مشكلات.',
  'No post selected.': 'لا يوجد منشور محدد.', 'Nothing to export.': 'لا شيء للتصدير.',
  'No elements. Add one from the top bar.': 'لا عناصر. أضف عنصرًا من الشريط العلوي.',
  'Forward': 'للأمام', 'Backward': 'للخلف', 'Duplicate': 'تكرار', 'Delete': 'حذف',
  // quotes panel
  'Quote': 'اقتباس', 'Translation': 'الترجمة', 'Category': 'التصنيف', 'Source': 'المصدر', 'Archive': 'الأرشيف',
  'Scholar Name': 'اسم العالم', 'Scholar Latin': 'اسم العالم باللاتينية', 'Portrait': 'صورة العالم', 'Band': 'الشريط السفلي', 'Divider': 'الفاصل',
  'Use Quote': 'استخدام الاقتباس', 'Use': 'استخدام', 'Checked': 'تم التحقق', 'Needs Checking': 'يحتاج مراجعة', 'Wrong': 'غير صحيح',
  'All Categories': 'كل التصنيفات', 'Search quotes...': 'بحث في الاقتباسات...',
  'Photo Library': 'مكتبة الصور', 'Custom Upload': 'رفع صورة مخصصة', 'Search photos...': 'بحث في الصور...',
  'Loading photos...': 'جارٍ تحميل الصور...', 'No photos found': 'لم يتم العثور على صور',
  'Blur': 'تمويه', 'Darken': 'تعتيم', 'Background': 'الخلفية', 'Frame': 'الإطار', 'Brand': 'العلامة', 'Counter label': 'رقم المنشور', 'Place & date': 'المكان والتاريخ', 'Poet': 'الشاعر', 'Theme line': 'سطر الموضوع', 'Seal caption': 'نص الختم',
  'Import': 'استيراد',
  'File': 'ملف',
  '{n} posts': '{n} منشور',
  '{n} days': '{n} يوم',
  'Paste the whole reply of the content AI (with its ```json blocks), or upload the file.': 'الصق ردّ ذكاء المحتوى كاملًا (مع كتل ```json)، أو ارفع الملف.',
  'Imported {a} new, {u} updated': 'استُورد {a} جديد، وحُدّث {u}',
  'Nothing imported': 'لم يُستورد شيء',
  '{n} with problems': '{n} فيها مشاكل',
  'All days': 'كل الأيام',
  'Day {n}': 'اليوم {n}',
  'All types': 'كل الأنواع',
  'Search text, poet, theme…': 'ابحث في النص أو الشاعر أو الموضوع…',
  'No content yet. Import the first days.': 'لا يوجد محتوى بعد. استورد الأيام الأولى.',
  'Make post': 'اصنع منشورًا',
  'Caption': 'التعليق',
  'Caption copied': 'نُسخ التعليق',
  'Could not copy — select the text and copy it': 'تعذّر النسخ — حدّد النص وانسخه',
  'Fix the problems first': 'أصلح المشاكل أولًا',
  'Open the post made from this': 'افتح المنشور المصنوع من هذا',
  '{n} made': 'صُنع {n}',
  'Post made in “{s}”': 'صُنع المنشور بنمط «{s}»',
  'Hidden (nothing for them in this content): {r}': 'أُخفيت (لا محتوى لها هنا): {r}',
  'Story of a poem': 'قصة قصيدة',
  'Arabic word': 'كلمة عربية',
  'Word differences': 'فروق لغوية',
  'Misattributed': 'يُنسب خطأً',
  'Complete the bayt': 'أكمل البيت',
  'Two poets': 'شاعران',
  'Wisdom': 'حكمة',
  'Question': 'سؤال',
  'Story quiz': 'ستوري: من القائل؟',
  'Story ayah': 'ستوري: آية',
  'Heading': 'عنوان',
  'Body': 'نص الشرح',
  'Second hemistich': 'العجز',
  'Details line': 'سطر التفاصيل',
  'Topic label': 'تسمية الموضوع',
  'Slide counter': 'رقم الشريحة',
  'Another style': 'نمط آخر',
  'Now in “{s}” (Ctrl+Z to go back)': 'الآن بنمط «{s}» (Ctrl+Z للرجوع)',
  'Day {n}: {m} posts made': 'اليوم {n}: صُنع {m} منشور',
  'Skipped (fix their problems first): {s}': 'تُركت (أصلح مشاكلها أولًا): {s}',
  'Make every post of day {n}': 'اصنع كل منشورات اليوم {n}',
  'The writer did not say how sure it is (no confidence) — check the text and who said it before posting.': 'لم يذكر الكاتب درجة ثقته — تحقّق من النص وقائله قبل النشر.',
  '{name}: letter spacing pulls Arabic letters apart — set it to 0.': '{name}: تباعد الحروف يفصل الحروف العربية المتصلة — اجعله 0.',
  'This post uses {n} Arabic fonts ({f}) — 2 or 3 look calmer.': 'في هذا المنشور {n} خطوط عربية ({f}) — خطّان أو ثلاثة أهدأ.',
  '{name} is bigger than the main text — the main text should lead.': '{name} أكبر من النص الرئيسي — النص الرئيسي يجب أن يتصدّر.',
  'The post is crowded: text covers {p}% of it — leave more empty space.': 'المنشور مزدحم: النص يغطي {p}% منه — اترك مساحة فارغة أكبر.',
  'Checking…': 'جارٍ الفحص…',
  'My text': 'نصي',
  'Sample': 'نموذج',
  'Show my text in the previews': 'اعرض نصي في المعاينات',
  'Search styles…': 'ابحث في الأنماط…',
  'No style matches.': 'لا نمط مطابق.',
  'All': 'الكل',
  'Poetry': 'شعر',
  'Word': 'كلمة',
  'With photo': 'بصورة',
  'Dark': 'داكن',
  'Carousel': 'كاروسيل',
  'now': 'الآن',
  '{n} min': '{n} د',
  '{n} h': '{n} س',
  'Search posts…': 'ابحث في المنشورات…',
  'Oldest': 'الأقدم',
  'Newest': 'الأحدث',
  'PageUp / PageDown: previous / next post': 'PageUp / PageDown: المنشور السابق / التالي',
  'No post matches.': 'لا منشور مطابق.',
  'Previous / next post': 'المنشور السابق / التالي',
  'Add': 'إضافة',
  'Main text': 'النص الرئيسي',
  'Select the element underneath (background panels, frames)': 'اختر العنصر الذي تحته (الألواح والإطارات الخلفية)',
  'Find anything (Ctrl+K)': 'ابحث عن أي شيء (Ctrl+K)',
  'Type a post, style, format, panel or action…': 'اكتب منشورًا أو نمطًا أو مقاسًا أو لوحة أو أمرًا…',
  'Nothing found.': 'لا شيء.',
  'Action': 'أمر',
  'Hide tashkeel on all text': 'إخفاء التشكيل من كل النصوص',
  'Show tashkeel on all text': 'إظهار التشكيل في كل النصوص',
  'Switch interface language (English / العربية)': 'تبديل لغة الواجهة (English / العربية)',
  'Import content': 'استيراد المحتوى',
  'New post': 'منشور جديد',
  'Find anything: post, style, format, panel, action': 'ابحث عن أي شيء: منشور، نمط، مقاس، لوحة، أمر',
  'This style is designed around its own colours (a photo or a profile picture): profile looks are not applied, so its text always stays readable.': 'هذا النمط مصمَّم بألوانه الخاصة (صورة أو صورة حساب): لا تُطبَّق عليه مظاهر الحساب، لذلك يبقى نصه مقروءًا دائمًا.',
  'Halo circle': 'هالة دائرية', 'Halo Color': 'لون الهالة', 'Halo Size': 'حجم الهالة', 'Halo Y': 'موضع الهالة',
  'Drop Shadow': 'ظل ساقط', 'Normal': 'عادي', 'Italic': 'مائل', 'Border': 'الإطار', 'Radius': 'الاستدارة',
  // inspector
  'Post': 'المنشور', 'Element': 'العنصر', 'Document': 'المستند', 'Look': 'المظهر', 'Style': 'النمط', 'Texture': 'الملمس', 'Palette': 'الألوان',
  'Transform': 'الموضع والحجم', 'Typography': 'الخط والنص', 'Image': 'الصورة', 'Rule': 'الخط الفاصل', 'Dots': 'النقاط', 'Seal': 'الختم', 'Actions': 'إجراءات', 'Shortcuts': 'اختصارات',
  'Title': 'العنوان', 'Tashkeel': 'التشكيل', 'Show on all': 'إظهار في الكل', 'Hide on all': 'إخفاء من الكل', 'With': 'مع', 'Without': 'بدون',
  'Reset layout': 'إعادة التخطيط', 'Reset position': 'إعادة الموضع',
  'Follow profile ({name})': 'اتباع الحساب ({name})', '{name} — this post only': '{name} — لهذا المنشور فقط', 'Style colours — this post only': 'ألوان النمط — لهذا المنشور فقط', 'style colours': 'ألوان النمط',
  'Intensity': 'الشدة', 'Scale': 'الحجم', 'Tint': 'اللون', 'Blend': 'المزج',
  'multiply': 'ضرب', 'screen': 'شاشة', 'overlay': 'تراكب', 'darken': 'تغميق', 'lighten': 'تفتيح', 'normal': 'عادي',
  'Paper': 'الورق', 'Ink': 'الحبر', 'Accent': 'التمييز', 'Muted': 'الهادئ', 'Panel': 'اللوح', 'Highlight': 'التظليل',
  'Lock (L)': 'قفل (L)', 'Hide (H)': 'إخفاء (H)', 'Bring to front': 'إلى الأمام', 'Send to back': 'إلى الخلف',
  'X': 'س', 'Y': 'ص', 'Width': 'العرض', 'Height': 'الارتفاع', 'Rotation': 'الدوران', 'Opacity': 'الشفافية',
  'Content': 'النص', 'Style part of the text': 'تنسيق جزء من النص',
  'Double-click the text on the canvas, select words, use the toolbar. Or type:': 'انقر مرتين على النص في اللوحة، حدّد الكلمات، واستخدم شريط الأدوات. أو اكتب:',
  'Font': 'الخط', 'Apply to all': 'تطبيق على الكل', 'Auto-fit': 'ملاءمة تلقائية', 'ON': 'تشغيل', 'OFF': 'إيقاف', 'Size': 'الحجم', 'Line H': 'تباعد الأسطر', 'Tracking': 'تباعد الحروف',
  'Weight': 'السماكة', 'Align': 'المحاذاة', 'Color': 'اللون', 'Colour': 'اللون', 'Position': 'الموضع', 'Highlight bar': 'شريط التظليل',
  'Bayt': 'البيت', 'Stacked (sadr / ajuz)': 'متتابع (صدر / عجز)', 'Side-by-side (diwan)': 'متجاور (ديوان)', 'Boxed': 'داخل إطار', 'Box bg': 'خلفية الإطار', 'Box fg': 'لون نص الإطار',
  'Cover': 'تغطية', 'Contain': 'احتواء', 'Center': 'الوسط', 'Top': 'الأعلى', 'Bottom': 'الأسفل', 'Fade mask': 'تلاشٍ',
  'Thickness': 'السماكة', 'Count': 'العدد', 'Text': 'النص', 'Ring': 'الإطار', 'Bg': 'الخلفية',
  'Drag to move · Handles resize (Shift keeps proportions) · Top knob rotates · Arrow keys nudge 2px, Shift+Arrow 20px · Alt while dragging turns snapping off · Double-click edits text · Ctrl+D duplicate · Delete removes · Ctrl+Z undo':
    'اسحب للتحريك · المقابض لتغيير الحجم (Shift يحفظ النسبة) · المقبض العلوي للتدوير · الأسهم تحرك 2px و Shift+سهم 20px · Alt أثناء السحب يوقف الالتصاق · النقر المزدوج لتحرير النص · Ctrl+D تكرار · Delete حذف · Ctrl+Z تراجع',
  // element types
  'verse': 'بيت', 'headline': 'عنوان', 'paragraph': 'فقرة', 'label': 'تسمية', 'logo': 'شعار', 'footer': 'تذييل', 'counter': 'عدّاد', 'rule': 'خط', 'dots': 'نقاط', 'seal': 'ختم', 'image': 'صورة',
  // textures
  'Laid Paper': 'ورق مضلّع', 'Cotton Paper': 'ورق قطني', 'Stone Paper (visible grain)': 'ورق حجري (حبيبات ظاهرة)', 'Aged Parchment': 'رَقّ قديم',
  'Frosted / Snow (light)': 'صقيع / ثلج (فاتح)', 'Fine Dark Grain': 'حبيبات داكنة ناعمة', 'Geometric Tessellation (dark)': 'زخرفة هندسية (داكنة)', 'Calligraphic Watermark': 'علامة خطية مائية', 'Dot Grid': 'شبكة نقاط',
  // font picker
  'Search {n} fonts': 'ابحث في {n} خطًا', 'Rescan font folder': 'إعادة فحص مجلد الخطوط', 'Favorites': 'المفضلة',
  'Arabic + tashkeel': 'عربي + تشكيل', 'Arabic, no tashkeel': 'عربي بلا تشكيل', 'Latin only': 'لاتيني فقط',
  'Hidden (you don’t like these)': 'مخفية (لا تعجبك)', 'Not in your font folder': 'ليس في مجلد خطوطك',
  'I don’t like this font — hide it (AI agents won’t use it either)': 'لا يعجبني هذا الخط — أخفِه (ولن يستخدمه وكلاء الذكاء الاصطناعي)',
  'Show this font again': 'أظهر هذا الخط مجددًا', 'Remove from favorites': 'إزالة من المفضلة', 'Add to favorites (goes to the top)': 'أضف إلى المفضلة (يصعد إلى الأعلى)',
  '“{f}” removed: replaced with “{g}” in {n} post(s).': 'أُزيل «{f}»: استُبدل بـ«{g}» في {n} منشور.', '“{f}” hidden.': 'أُخفي «{f}».', 'Show {n} hidden font(s)': 'إظهار الخطوط المخفية ({n})', 'Hide the fonts you hid': 'إخفاء الخطوط المخفية',
  'No fonts found. Set fontsDirs in studio.config.json.': 'لم توجد خطوط. حدّد fontsDirs في studio.config.json.',
  // feedback
  'I like this post': 'يعجبني هذا المنشور', "I don't like this post": 'لا يعجبني هذا المنشور',
  'What do you like about it?': 'ما الذي أعجبك فيه؟', 'What don’t you like?': 'ما الذي لم يعجبك؟', '(optional)': '(اختياري)',
  'e.g. the big bayt with lots of space': 'مثلًا: البيت الكبير مع مساحة واسعة', 'e.g. the footer font is too thin': 'مثلًا: خط التذييل رفيع جدًا',
  'AI agents read this before they work.': 'يقرأ وكلاء الذكاء الاصطناعي هذا قبل العمل.', 'Save': 'حفظ',
  'Noted: you like this one': 'سُجّل: أعجبك هذا المنشور', 'Noted: you don’t like this one': 'سُجّل: لم يعجبك هذا المنشور',
  // text toolbar + handles + context menu
  'Bold (Ctrl+B)': 'عريض (Ctrl+B)', 'Accent colour': 'لون التمييز', 'Inverted tag': 'وسم معكوس', 'Clear styling': 'إزالة التنسيق', 'Colour: {c}': 'اللون: {c}',
  'ink': 'الحبر', 'muted': 'الهادئ', 'paper': 'الورق', 'panel': 'اللوح',
  'Drag to rotate (Shift = 15° steps)': 'اسحب للتدوير (Shift = خطوات 15°)', 'Locked': 'مقفل',
  'Copy': 'نسخ', 'Paste': 'لصق',
  'AI agent: {a}': 'وكيل الذكاء الاصطناعي: {a}',
  // shortcuts overlay
  'Keyboard shortcuts': 'اختصارات لوحة المفاتيح', 'Selection & editing': 'التحديد والتحرير', 'Move & nudge': 'التحريك', 'Arrange': 'الترتيب', 'History': 'السجل', 'View': 'العرض',
  'Select element': 'تحديد عنصر', 'Edit text inline': 'تحرير النص مباشرة', 'Deselect / cancel edit': 'إلغاء التحديد / التحرير', 'Remove element': 'حذف العنصر',
  'Move element (snaps to centre, edges, other elements)': 'تحريك العنصر (يلتصق بالوسط والحواف والعناصر)', 'Move / resize without snapping': 'تحريك / تغيير الحجم بلا التصاق',
  'Resize (Shift on a corner keeps proportions)': 'تغيير الحجم (Shift على الزاوية يحفظ النسبة)', 'Rotate (Shift = 15° steps)': 'تدوير (Shift = خطوات 15°)',
  'Nudge 2px': 'تحريك 2px', 'Nudge 20px': 'تحريك 20px', 'Duplicate element': 'تكرار العنصر', 'Copy / paste element': 'نسخ / لصق العنصر',
  'Lock / unlock': 'قفل / فتح', 'Hide / show': 'إخفاء / إظهار', 'Undo': 'تراجع', 'Redo': 'إعادة', 'Toggle this overlay': 'إظهار / إخفاء هذه اللوحة', 'Close overlays': 'إغلاق اللوحات',
  // QA (element names + messages)
  'Headline': 'العنوان', 'Label': 'التسمية', 'Logo': 'الشعار', 'Footer': 'التذييل', 'Counter': 'العدّاد',
  '{name}: font “{f}” is not in your font folder.': '{name}: الخط «{f}» ليس في مجلد خطوطك.',
  '{name}: “{f}” cannot draw {chars}. Pick another font.': '{name}: الخط «{f}» لا يرسم {chars}. اختر خطًا آخر.',
  "{name}: text doesn't fit its box. Make the box bigger, the text smaller, or turn on Auto-fit.": '{name}: النص لا يتسع لإطاره. كبّر الإطار أو صغّر النص أو فعّل الملاءمة التلقائية.',
  '{name}: goes past the edge of the post.': '{name}: يخرج عن حدود المنشور.',
  '{name}: too close to the {where} edge — Instagram {what} this area.': '{name}: قريب جدًا من {where} — إنستغرام {what} هذه المنطقة.',
  'top': 'الحافة العليا', 'bottom': 'الحافة السفلى', 'side': 'الحافة الجانبية', 'buttons cover': 'تغطي أزراره', 'crops': 'يقص',
  '{name}: low contrast with the background ({c}:1).': '{name}: تباين ضعيف مع الخلفية ({c}:1).',
  '{name}: partly outside the post.': '{name}: جزء منه خارج المنشور.',
  '{a} overlaps {b}.': '{a} يتداخل مع {b}.',
  "{name}: “{f}” is a font you hid (you don't like it).": '{name}: «{f}» خط أخفيته (لا يعجبك).',
  // AI assistant panel
  'AI assistant (Antigravity)': 'المساعد الذكي (Antigravity)',
  'AI': 'الذكاء',
  'AI assistant': 'المساعد الذكي',
  'Antigravity CLI on this computer': 'Antigravity CLI على هذا الجهاز',
  'New chat': 'محادثة جديدة',
  'The Antigravity CLI (agy) was not found. Install it, run “agy” once in a terminal to sign in, then open this panel again.': 'لم يُعثر على Antigravity CLI \u200f(agy). ثبّته، وشغّل «agy» مرة واحدة في الطرفية لتسجيل الدخول، ثم افتح هذه اللوحة من جديد.',
  'Let agy use the studio tools without asking each time (only these tools).': 'اسمح لـ agy باستخدام أدوات الاستوديو دون أن يسأل كل مرة (هذه الأدوات فقط).',
  'Allow': 'سماح',
  'Tell the AI what to change, in Arabic or English. For example:': 'اكتب للمساعد ما تريد تغييره، بالعربية أو الإنجليزية. مثلاً:',
  'Make the background dark green and the text cream': 'اجعل الخلفية خضراء داكنة والنص كريمياً',
  'Hide tashkeel and export at 2×': 'أخفِ التشكيل وصدّر بدقة 2×',
  'Thinking…': 'يفكر…',
  'Message the AI… (Enter to send)': 'اكتب للمساعد… (Enter للإرسال)',
  'Stop': 'إيقاف',
  'Send': 'إرسال',
  'Reading the post…': 'يقرأ المنشور…',
  'Looking at the options…': 'يطّلع على الخيارات…',
  'Changing the post…': 'يعدّل المنشور…',
  'Exporting…': 'يصدّر…',
};

function fill(s: string, vars?: Record<string, string | number>) {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

/** Translate outside React (QA messages, toasts). */
export function tr(en: string, vars?: Record<string, string | number>): string {
  return fill(useLang.getState().lang === 'ar' ? AR[en] ?? en : en, vars);
}

/** Hook: re-renders when the language changes. */
export function useT() {
  const lang = useLang((s) => s.lang);
  return (en: string, vars?: Record<string, string | number>) => fill(lang === 'ar' ? AR[en] ?? en : en, vars);
}

// English plural helper for "{n} problem(s)" style keys
export function plural(en: string, n: number) {
  return useLang.getState().lang === 'ar' ? tr(en, { n }) : fill(en.replace(/\(s\)/g, n === 1 ? '' : 's'), { n });
}
