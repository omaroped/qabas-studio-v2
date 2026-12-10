<p align="center">
  <img src="editor/public/og-image.png" alt="قَبَس ستوديو، محرّر تصميم للمنشورات والكاروسيلات العربية" width="100%">
</p>

<div dir="rtl">

# قَبَس ستوديو

**محرّر تصميم للمنشورات والكاروسيلات العربية.** ابدأ من قالب أو صِف فكرتك للمساعد، ثم عدّل النص والخط والألوان على اللوحة وصدّر التصميم. قبس لصنّاع المحتوى الذين يريدون ضبط الحرف والتشكيل وتكوين كل شريحة.

**[جرّب قبس الآن على الويب](https://qabas-studio-v2.pages.dev)** · [تشغيل قبس](#تشغيل-قبس) · [المساهمة](#المساهمة) · [دليل المحرّر](editor/README.md)

## داخل المحرّر

<img src="design/brand/editor-preview.png" alt="لقطة من قبس بواجهة عربية، تعرض تصميم ذاكرة المكان وشريط الشرائح ومحادثة مساعد التصميم" width="100%">

- **تحرير عربي** مع اتجاه من اليمين إلى اليسار، ومعاينة للخط والتشكيل، وتحكّم بطبقات النص والصور.
- **كاروسيل وهوية متّسقة** مع قوالب قابلة للتعديل، ولوحات ألوان ومكوّنات تعيد استخدامها.
- **مساعد تصميم داخل مساحة العمل** يقبل الوصف بالعربية. اربط مزوّد API، أو استخدم Antigravity أو Claude Code في النسخة المحلية إذا كان حسابك يدعم تشغيله.
- **فحص وتصدير** لمراجعة احتواء النص وتغطية الخط قبل إخراج PNG أو PDF للكاروسيل. يدعم المحرّر المحلي تصدير تصميم Reel أو Story ثابت إلى MP4 مع صوت اختياري عبر FFmpeg.

## تشغيل قبس

ثبّت [Node.js 22](https://nodejs.org/) وشغّل الأوامر التالية من جذر المشروع.

</div>

```bash
cd editor
npm ci
npm run studio
```

<div dir="rtl">

افتح [المحرّر المحلي](http://127.0.0.1:8765/). للتبديل إلى العربية، اضغط **ع** في شريط الأدوات، أو اختر لغة الواجهة من قائمة **المزيد** على الجوال. أضف مجلد خطوطك من إعدادات النسخة المحلية الموضّحة في [دليل المحرّر](editor/README.md).

نسخة الويب تبدأ بالعربية وتحفظ التصاميم في متصفحك. لبنائها ومعاينتها محليًا شغّل `npm run build:web` ثم `npm run preview:web` من داخل `editor/`. تتوفر إعدادات الاستضافة في [دليل النشر](docs/guides/DEPLOY.md).

## المساهمة

إذا ظهر قصّ في التشكيل، أو خلل في ترتيب النص، أو صعوبة على الجوال، افتح بلاغًا على GitHub مع الخط وخطوات إعادة المشكلة. ويمكنك المساهمة بتحسين ترجمة الواجهة أو إضافة قالب أو إصلاح مشكلة في المحرّر. قبل إرسال تغيير برمجي، شغّل `npm run typecheck` و`npm run lint` واتّبع [دليل اختبار الواجهة](editor/README.md#test-it-like-a-user).

## حالة المشروع

قبس قيد التطوير. ملفات الشعار وألوانه وطريقة استخدامها في [دليل الهوية](design/brand/README.md). الشيفرة مرخّصة بترخيص MIT (انظر [LICENSE](LICENSE)). الخطوط في `editor/fonts/` تبقى تحت ترخيصها الخاص SIL Open Font License، والتفاصيل في [دليل تراخيص الخطوط](docs/guides/font-licences.md).

</div>

<details>
<summary>English overview</summary>

Try it online: https://qabas-studio-v2.pages.dev

Qabas Studio is an Arabic-first editor for social posts and carousels, with editable text layers, Arabic typesetting and an in-editor design assistant. Run `npm ci` and `npm run studio` from `editor/` to get started. See the [editor guide](editor/README.md) for technical details and the [deployment guide](docs/guides/DEPLOY.md) for the static web build. The code is MIT-licensed ([LICENSE](LICENSE)); the bundled fonts keep their own SIL Open Font License.

</details>
