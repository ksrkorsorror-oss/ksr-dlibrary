# แผนงานพัฒนาต่อยอด KSR-DLibrary (กสร. ห้องสมุดดิจิทัล)

## ระยะที่ 1: ระบบจัดการหลังบ้าน (Admin & Content Management)
- [ ] หน้าเข้าสู่ระบบ (`/admin.html`) ด้วย Supabase Auth (Unified Authentication Gate) และ RLS
- [ ] จัดการคลังเอกสาร (เพิ่ม / แก้ไข / ลบ / สลับสถานะเผยแพร่–ซ่อน / กำหนด `library_sort_order`)
- [ ] รองรับ Hybrid Storage 3 ระดับ (ไฟล์เล็กในโปรเจกต์, PDF ≤ 5 MB ใน Supabase Storage, ไฟล์ใหญ่ผ่าน Google Drive / YouTube)

## ระยะที่ 2: ประสบการณ์การอ่านและการค้นหา (Reader & Discovery)
- [ ] หน้าต่างอ่านในตัว (In-App Reader) สำหรับ PDF และลิงก์ Google Drive (`/preview`)
- [ ] เพิ่มคอลัมน์คำค้น (`keywords`) เพื่อช่วยให้ค้นหาภาษาไทยแม่นยำขึ้น
- [ ] รองรับ Pagination เพื่อประหยัด Supabase Egress

## ระยะที่ 3: การเรียนรู้และแบบทดสอบ (Learning & Assessment)
- [ ] เชื่อมแบบทดสอบออนไลน์หลังอ่านคู่มือ (จาก `exams/`)
- [ ] สถิติการเข้าอ่านแต่ละเล่ม (View Counter)

## ระยะที่ 4: ความปลอดภัยและมาตรฐานองค์กร (Governance & Scale)
- [ ] บันทึกประวัติการแก้ไข (Audit Log)
- [ ] รองรับหลายบทบาท (`admin` / `editor`)
