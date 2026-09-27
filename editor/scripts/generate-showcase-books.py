import json
import os

posts_data = [
    {
        "id": "book_intro_01_diwan_al_arab",
        "title": "كتاب ١: ديوان العرب - روائع القصيد",
        "format": "feed",
        "styleId": "cinematic-midnight",
        "textureId": "fine-dark-grain",
        "textureConfig": {"tint": "#FFFFFF", "intensity": 0.16, "scale": 1.0, "blend": "screen"},
        "palette": {"paper": "#0E1016", "ink": "#FFFFFF", "accent": "#D4AF73", "muted": "#A0A5B0", "panel": "#151922", "highlight": "#2D2818"},
        "elements": [
            {"id": "logo", "type": "logo", "x": 86, "y": 7, "width": 20, "height": 5, "rotation": 0, "opacity": 1, "zIndex": 2, "fontFamily": "thmanyah serif display", "fontSize": 24, "fontSizeAuto": True, "letterSpacing": 0, "fontWeight": 400, "textAlign": "right", "color": "#FFFFFF", "text": "قَـبَـس"},
            {"id": "pill", "type": "paragraph", "x": 24, "y": 7, "width": 38, "height": 3.5, "rotation": 0, "opacity": 1, "zIndex": 2, "fontFamily": "Asal Arabic ITF", "fontSize": 12, "fontSizeAuto": True, "letterSpacing": 1, "fontWeight": 400, "textAlign": "left", "color": "#D4AF73", "text": "الكتاب الأول • ديوان العرب"},
            {"id": "topic", "type": "paragraph", "x": 50, "y": 28, "width": 64, "height": 5, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "thmanyah serif display", "fontSize": 26, "fontSizeAuto": True, "letterSpacing": 0, "fontWeight": 700, "textAlign": "center", "color": "#D4AF73", "text": "فِي مَعْنَى الحِكْمَةِ وَالثَّبَات"},
            {"id": "line", "type": "rule", "x": 50, "y": 33, "width": 28, "height": 0.2, "rotation": 0, "opacity": 1, "zIndex": 2, "color": "#D4AF73", "thickness": 1.5},
            {"id": "verse", "type": "verse", "x": 50, "y": 50, "width": 84, "height": 26, "rotation": 0, "opacity": 1, "zIndex": 4, "fontFamily": "NT Panorama Naskh", "fontSize": 62, "fontSizeAuto": True, "lineHeight": 1.9, "letterSpacing": 0, "fontWeight": 400, "textAlign": "center", "color": "#FFFFFF", "text": "عَلى قَدْرِ أَهْلِ العَزْمِ تَأْتي العَزائِمُ\nوَتَأْتي عَلى قَدْرِ الكِرامِ المَكارِمُ", "baytLayout": "stacked"},
            {"id": "poet", "type": "paragraph", "x": 50, "y": 68, "width": 54, "height": 4.5, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "Asal Arabic ITF", "fontSize": 22, "fontSizeAuto": True, "letterSpacing": 1, "fontWeight": 700, "textAlign": "center", "color": "#D4AF73", "text": "— أَبُو الطَّيِّبِ المُتَنَبِّي —"},
            {"id": "footer", "type": "footer", "x": 50, "y": 93, "width": 80, "height": 3.5, "rotation": 0, "opacity": 1, "zIndex": 2, "fontFamily": "Asal Arabic ITF", "fontSize": 11.5, "fontSizeAuto": True, "letterSpacing": 1.5, "fontWeight": 400, "textAlign": "center", "color": "#A0A5B0", "text": "سِلْسِلَةُ قَبَس • مَكْتَبَةُ الأَدَبِ وَالشِّعْرِ العَرَبِيّ"}
        ]
    },
    {
        "id": "book_intro_02_dostoyevsky_solitude",
        "title": "كتاب ٢: مذكرات قبو - دوستويفسكي",
        "format": "feed",
        "styleId": "mustard-popart",
        "textureId": "cotton-paper",
        "textureConfig": {"tint": "#121110", "intensity": 0.15, "scale": 1.0, "blend": "multiply"},
        "palette": {"paper": "#F0B90B", "ink": "#121110", "accent": "#D97706", "muted": "#6B5712", "panel": "#F8F6EB", "highlight": "#FDE047"},
        "elements": [
            {"id": "card", "type": "paragraph", "x": 50, "y": 48, "width": 84, "height": 62, "rotation": 0, "opacity": 1, "zIndex": 1, "boxed": True, "boxBg": "#F8F6EB", "boxBorder": "1px solid #E5DFCA", "boxRadius": 6, "fontFamily": "Asal Arabic ITF", "fontSize": 1, "fontSizeAuto": False, "letterSpacing": 0, "fontWeight": 400, "textAlign": "center", "color": "#121110", "text": ""},
            {"id": "quote_glyph", "type": "paragraph", "x": 82, "y": 24, "width": 14, "height": 8, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "thmanyah serif display", "fontSize": 54, "fontSizeAuto": True, "letterSpacing": 0, "fontWeight": 400, "textAlign": "center", "color": "#D97706", "text": "”"},
            {"id": "quote", "type": "paragraph", "x": 50, "y": 46, "width": 74, "height": 34, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "thmanyah serif display", "fontSize": 34, "fontSizeAuto": True, "lineHeight": 1.6, "letterSpacing": 0, "fontWeight": 400, "textAlign": "center", "color": "#121110", "text": "==العزلة زاوية صغيرة==\nيقف فيها المرء\n==أمام عقله وتأملاته.=="},
            {"id": "author", "type": "paragraph", "x": 50, "y": 68, "width": 60, "height": 4, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "Asal Arabic ITF", "fontSize": 18, "fontSizeAuto": True, "letterSpacing": 1, "fontWeight": 700, "textAlign": "center", "color": "#6B5712", "text": "— فـيـودور دوستويفسكي • «مذكرات قبو» —"},
            {"id": "footer_tag", "type": "footer", "x": 50, "y": 92, "width": 60, "height": 3, "rotation": 0, "opacity": 1, "zIndex": 2, "fontFamily": "Inter", "fontSize": 11, "fontSizeAuto": True, "letterSpacing": 2, "fontWeight": 400, "textAlign": "center", "color": "#121110", "text": "QABAS CLASSIC READS"}
        ]
    },
    {
        "id": "book_intro_03_quran_reflections",
        "title": "كتاب ٣: تأملات في ظلال القرآن",
        "format": "feed",
        "styleId": "torn-parchment-cyan",
        "textureId": "aged-parchment",
        "textureConfig": {"tint": "#0E7490", "intensity": 0.2, "scale": 1.0, "blend": "multiply"},
        "palette": {"paper": "#88D9E6", "ink": "#1F2937", "accent": "#0E7490", "muted": "#64748B", "panel": "#FAFDFD", "highlight": "#CFFAFE"},
        "elements": [
            {"id": "card_bg", "type": "paragraph", "x": 50, "y": 50, "width": 86, "height": 86, "rotation": 0, "opacity": 1, "zIndex": 1, "boxed": True, "boxBg": "#FAFDFD", "boxBorder": "1px solid #E2E8F0", "boxRadius": 8, "fontFamily": "Asal Arabic ITF", "fontSize": 1, "fontSizeAuto": False, "letterSpacing": 0, "fontWeight": 400, "textAlign": "center", "color": "#1F2937", "text": ""},
            {"id": "halo_portrait", "type": "image", "x": 50, "y": 28, "width": 38, "height": 38, "rotation": 0, "opacity": 1, "zIndex": 2, "src": "/api/photos/file/al-tarefe-default", "fit": "contain", "halo": True, "haloColor": "#BAE6FD", "haloSize": 85, "haloY": 38, "borderRadius": 0, "fadeMask": False},
            {"id": "brand_logo", "type": "logo", "x": 80, "y": 12, "width": 20, "height": 5, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "thmanyah serif display", "fontSize": 18, "fontSizeAuto": True, "letterSpacing": 0, "fontWeight": 400, "textAlign": "center", "color": "#0E7490", "text": "قَـبَـس"},
            {"id": "header_tag", "type": "paragraph", "x": 50, "y": 48, "width": 76, "height": 4, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "Asal Arabic ITF", "fontSize": 15, "fontSizeAuto": True, "letterSpacing": 0, "fontWeight": 700, "textAlign": "center", "color": "#0E7490", "text": "تَـأَمُّـلَاتٌ قُـرْآنِـيَّـة • سُـورَةُ النِّـسَـاء"},
            {"id": "verse_body", "type": "paragraph", "x": 50, "y": 64, "width": 76, "height": 22, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "NT Panorama Naskh", "fontSize": 24, "fontSizeAuto": True, "lineHeight": 1.75, "letterSpacing": 0, "fontWeight": 400, "textAlign": "center", "color": "#1F2937", "text": "تصديقًا لوعد الله في قوله: ﴿ولن يجعل الله للكافرين على المؤمنين سبيلا﴾؛ فحققوا إيمانكم تُنصروا، وأقيموا دينكم تظفروا."},
            {"id": "meta_date", "type": "paragraph", "x": 50, "y": 80, "width": 64, "height": 4, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "Asal Arabic ITF", "fontSize": 12, "fontSizeAuto": True, "lineHeight": 1.4, "letterSpacing": 0, "fontWeight": 400, "textAlign": "center", "color": "#64748B", "text": "الشيخ عبد العزيز الطريفي — «دُرَرُ التَّفْسِيرِ وَالبَيَان»"},
            {"id": "footer_ig", "type": "footer", "x": 50, "y": 96, "width": 60, "height": 3, "rotation": 0, "opacity": 1, "zIndex": 2, "fontFamily": "Inter", "fontSize": 11, "fontSizeAuto": True, "letterSpacing": 2, "fontWeight": 400, "textAlign": "center", "color": "#FFFFFF", "text": "@QAB.ASA"}
        ]
    },
    {
        "id": "book_intro_04_nayef_thought",
        "title": "كتاب ٤: فقه العمران والحضارة - د. نايف بن نهار",
        "format": "square",
        "styleId": "scholar-side",
        "textureId": "laid-paper",
        "textureConfig": {"tint": "#C8BAA0", "intensity": 0.28, "scale": 1.0, "blend": "multiply"},
        "palette": {"paper": "#FAF7F0", "ink": "#1A1918", "accent": "#8E1B1B", "muted": "#54504D", "panel": "#F4EBD9", "highlight": "#FFF38C"},
        "elements": [
            {"id": "sand_band", "type": "paragraph", "x": 50, "y": 83, "width": 100, "height": 34, "rotation": 0, "opacity": 1, "zIndex": 1, "boxed": True, "boxBg": "#F4EBD9", "boxBorder": "1px solid #E6DAC4", "fontFamily": "Asal Arabic ITF", "fontSize": 1, "fontSizeAuto": False, "letterSpacing": 0, "fontWeight": 400, "textAlign": "center", "color": "#1A1918", "text": ""},
            {"id": "quote_text", "type": "paragraph", "x": 30, "y": 24, "width": 46, "height": 24, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "PanoramaNaskh", "fontSize": 28, "fontSizeAuto": True, "lineHeight": 1.6, "letterSpacing": 0, "fontWeight": 400, "textAlign": "right", "color": "#1A1918", "text": "«لسنا أمة (اقرأ) مجردة، بل نحن أمة: ﴿اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ﴾ فالقراءةُ بلا قيدٍ إيمانيّ قد تصنعُ ==مستبداً أو مفسداً==»"},
            {"id": "trans_text", "type": "paragraph", "x": 30, "y": 42, "width": 46, "height": 8, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "Georgia", "fontStyle": "italic", "fontSize": 14, "fontSizeAuto": True, "lineHeight": 1.35, "letterSpacing": 0, "fontWeight": 400, "textAlign": "right", "color": "#54504D", "text": "We are not merely the nation of Read—we are the nation of Read in the name of your Lord who created."},
            {"id": "scholar_name", "type": "paragraph", "x": 30, "y": 55, "width": 46, "height": 4, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "Asal Arabic ITF", "fontWeight": 900, "fontSize": 24, "fontSizeAuto": True, "letterSpacing": 0, "textAlign": "right", "color": "#1A1918", "text": "د. نايف بن نهار"},
            {"id": "scholar_title", "type": "paragraph", "x": 30, "y": 60, "width": 46, "height": 3.5, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "Inter", "fontSize": 12, "fontSizeAuto": True, "letterSpacing": 0, "fontWeight": 400, "textAlign": "right", "color": "#54504D", "text": "Dr. Nayef Bin Nahar · Ibn Khaldon Center"},
            {"id": "signature", "type": "paragraph", "x": 30, "y": 92, "width": 46, "height": 3, "rotation": 0, "opacity": 1, "zIndex": 2, "fontFamily": "Inter", "fontSize": 11, "fontSizeAuto": True, "letterSpacing": 2, "fontWeight": 400, "textAlign": "left", "color": "#9E2A2B", "text": "CRAFTED BY QABAS 2026"},
            {"id": "scholar_img", "type": "image", "x": 76, "y": 58, "width": 48, "height": 75, "rotation": 0, "opacity": 1, "zIndex": 4, "src": "/api/photos/file/dr-nayef-default", "fit": "contain", "shadow": True, "fadeMask": False, "borderRadius": 0}
        ]
    },
    {
        "id": "book_intro_05_darwish_vintage",
        "title": "كتاب ٥: أثر الفراشة - محمود درويش",
        "format": "feed",
        "styleId": "vintage-scrapbook",
        "textureId": "laid-paper",
        "textureConfig": {"tint": "#7C7469", "intensity": 0.25, "scale": 1.0, "blend": "multiply"},
        "palette": {"paper": "#E4DDD2", "ink": "#1A1816", "accent": "#D97736", "muted": "#7C7469", "panel": "#F5F2EB", "highlight": "#FDE8D7"},
        "elements": [
            {"id": "logo_top", "type": "logo", "x": 86, "y": 8, "width": 20, "height": 5, "rotation": 0, "opacity": 1, "zIndex": 2, "fontFamily": "thmanyah serif display", "fontSize": 24, "fontSizeAuto": True, "letterSpacing": 0, "fontWeight": 400, "textAlign": "right", "color": "#1A1816", "text": "الأقوال"},
            {"id": "author_pill", "type": "paragraph", "x": 50, "y": 24, "width": 44, "height": 4.5, "rotation": 0, "opacity": 1, "zIndex": 4, "boxed": True, "boxBg": "#FAF7F2", "boxBorder": "1px solid #D8CFBF", "boxRadius": 4, "fontFamily": "Asal Arabic ITF", "fontSize": 16, "fontSizeAuto": True, "letterSpacing": 0, "fontWeight": 700, "textAlign": "center", "color": "#3D2412", "text": "مـحـمـود درويـش"},
            {"id": "glyph_orange", "type": "paragraph", "x": 82, "y": 38, "width": 14, "height": 6, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "thmanyah serif display", "fontSize": 54, "fontSizeAuto": True, "letterSpacing": 0, "fontWeight": 400, "textAlign": "center", "color": "#D97736", "text": "”"},
            {"id": "quote_card", "type": "paragraph", "x": 50, "y": 58, "width": 84, "height": 34, "rotation": 0, "opacity": 1, "zIndex": 3, "boxed": True, "boxBg": "#FAF8F5", "boxBorder": "1px solid #DDD5C7", "boxRadius": 6, "fontFamily": "NT Panorama Naskh", "fontSize": 30, "fontSizeAuto": True, "lineHeight": 1.75, "letterSpacing": 0, "fontWeight": 700, "textAlign": "center", "color": "#1A1816", "text": "هناك من يرى الحب حياة، وهناك من يراه كذبة،\nكلاهما صادق فالأول التقى بروحه، والثاني فقدها."},
            {"id": "footer_ig", "type": "footer", "x": 50, "y": 94, "width": 60, "height": 3, "rotation": 0, "opacity": 1, "zIndex": 2, "fontFamily": "Inter", "fontSize": 11, "fontSizeAuto": True, "letterSpacing": 2, "fontWeight": 400, "textAlign": "center", "color": "#7C7469", "text": "QABAS RETRO SELECTION"}
        ]
    },
    {
        "id": "book_intro_06_biocomputing_discovery",
        "title": "كتاب ٦: آفاق العلم والإعجاز - الحاسوب الحيوي",
        "format": "feed",
        "styleId": "carousel-cover",
        "textureId": "stone-paper",
        "textureConfig": {"tint": "#D4AF73", "intensity": 0.18, "scale": 1.0, "blend": "multiply"},
        "palette": {"paper": "#0E1015", "ink": "#F5F2EB", "accent": "#D4AF73", "muted": "#969187", "panel": "#1D212A"},
        "elements": [
            {"id": "frame_top", "type": "rule", "x": 50, "y": 4, "width": 92, "height": 0.2, "rotation": 0, "opacity": 1, "zIndex": 1, "color": "#414652", "thickness": 1},
            {"id": "frame_bottom", "type": "rule", "x": 50, "y": 96, "width": 92, "height": 0.2, "rotation": 0, "opacity": 1, "zIndex": 1, "color": "#414652", "thickness": 1},
            {"id": "chapter_index", "type": "paragraph", "x": 50, "y": 8, "width": 80, "height": 3.5, "rotation": 0, "opacity": 1, "zIndex": 2, "fontFamily": "DejaVuSansMono", "fontSize": 11, "fontSizeAuto": True, "letterSpacing": 2, "fontWeight": 400, "textAlign": "center", "color": "#D4AF73", "text": "[ 06 / 10 ]  •  SCIENCE & CREATION ARCHIVE"},
            {"id": "center_card", "type": "paragraph", "x": 50, "y": 40, "width": 84, "height": 40, "rotation": 0, "opacity": 1, "zIndex": 1, "boxed": True, "boxBg": "#1D212A", "boxBorder": "1px solid #414652", "boxRadius": 6, "fontFamily": "Asal Arabic ITF", "fontSize": 1, "fontSizeAuto": False, "letterSpacing": 0, "fontWeight": 400, "textAlign": "center", "color": "#1D212A", "text": ""},
            {"id": "headline_txt", "type": "headline", "x": 50, "y": 36, "width": 78, "height": 10, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "Asal Arabic ITF", "fontSize": 36, "fontSizeAuto": True, "letterSpacing": 0, "fontWeight": 700, "textAlign": "center", "color": "#F5F2EB", "text": "حَاسُوبٌ مِنْ خَلَايَا بَشَرِيَّةٍ حَيَّة!"},
            {"id": "sub_txt", "type": "paragraph", "x": 50, "y": 48, "width": 74, "height": 6, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "NT Panorama Naskh", "fontSize": 22, "fontSizeAuto": True, "letterSpacing": 0, "fontWeight": 400, "textAlign": "center", "color": "#D4AF73", "text": "بَيْنَ إِعْجَازِ الخَلْقِ.. وَأَوْهَامِ الوَعْيِ الآلِيّ"},
            {"id": "coords", "type": "paragraph", "x": 50, "y": 72, "width": 80, "height": 4, "rotation": 0, "opacity": 1, "zIndex": 2, "fontFamily": "DejaVuSansMono", "fontSize": 11, "fontSizeAuto": True, "letterSpacing": 1.5, "fontWeight": 400, "textAlign": "center", "color": "#969187", "text": "[ 1448 AH — MELBOURNE ]   37.8136° S, 144.9631° E"},
            {"id": "seal_qabas", "type": "seal", "x": 12, "y": 90, "width": 8, "height": 8, "rotation": 0, "opacity": 1, "zIndex": 3, "fontFamily": "Reem Kufi", "fontSize": 16, "color": "#D4AF73", "ringColor": "#414652", "background": "transparent", "text": "ق"}
        ]
    }
]

posts_dir = 'data/posts'
os.makedirs(posts_dir, exist_ok=True)
for p in posts_data:
    fp = os.path.join(posts_dir, f"{p['id']}.json")
    with open(fp, 'w', encoding='utf-8') as f:
        json.dump(p, f, ensure_ascii=False, indent=2)
    print('Updated showcase book post with precision layout:', p['id'])
