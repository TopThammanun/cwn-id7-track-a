| TC | ชื่อ | ผล | วินาที | GIF | ข้อความเมื่อไม่ผ่าน |
|---|---|---|---|---|---|
| TC-ENV-1 | /api/health ตอบ ok และ build-stamp ครบ | ผ่าน | 2.7 | [TC-ENV-1.gif](../../../evidence/gif/TC-ENV-1.gif) |  |
| TC-AUTH-1 | เข้าสู่ระบบได้ครบ 4 บัญชีและไปหน้าตามบทบาท | ผ่าน | 3.7 | [TC-AUTH-1.gif](../../../evidence/gif/TC-AUTH-1.gif) |  |
| TC-AUTH-2 | รหัสผ่านผิดเข้าไม่ได้ | ผ่าน | 1.7 | [TC-AUTH-2.gif](../../../evidence/gif/TC-AUTH-2.gif) |  |
| TC-G1-1 | ชุด 30 ภาพรับ และได้สถานะสุดท้ายครบใน 60 วินาที | ผ่าน | 4.2 | [TC-G1-1.gif](../../../evidence/gif/TC-G1-1.gif) |  |
| TC-G1-2 | ชุด 31 ภาพถูกปฏิเสธทั้งชุด | ผ่าน | 4.3 | [TC-G1-2.gif](../../../evidence/gif/TC-G1-2.gif) |  |
| TC-G1-3 | ชุดว่าง (0 ภาพ) ถูกปฏิเสธ | ผ่าน | 3.4 | [TC-G1-3.gif](../../../evidence/gif/TC-G1-3.gif) |  |
| TC-G2-1 | ภาพขนาด 5,242,880 ไบต์พอดีรับ | ผ่าน | 4.9 | [TC-G2-1.gif](../../../evidence/gif/TC-G2-1.gif) |  |
| TC-G2-2 | มีภาพ 5,242,881 ไบต์ 1 ภาพ ปฏิเสธทั้งชุด | ผ่าน | 4.3 | [TC-G2-2.gif](../../../evidence/gif/TC-G2-2.gif) |  |
| TC-G2-3 | มีไฟล์ชนิด GIF 1 ไฟล์ ปฏิเสธทั้งชุด | ผ่าน | 3.6 | [TC-G2-3.gif](../../../evidence/gif/TC-G2-3.gif) |  |
| TC-G3-1 | ชุดด่วน 5 ภาพรับ และ data-urgent=true | ผ่าน | 4.0 | [TC-G3-1.gif](../../../evidence/gif/TC-G3-1.gif) |  |
| TC-G3-2 | ชุดด่วน 6 ภาพถูกปฏิเสธทั้งชุด | ไม่ผ่าน | 0.8 | [TC-G3-2.gif](gif/TC-G3-2.gif) | Error: expect(received).toBe(expected) // Object.is equality |
| TC-G4-1 | ลำดับ 4:1 ด่วนติดกันไม่เกิน 4 ขณะมีงานปกติรอ | ผ่าน | 4.6 | [TC-G4-1.gif](../../../evidence/gif/TC-G4-1.gif) |  |
| TC-G5-1 | fail1 ล้ม 1 ครั้ง · fail2 ล้ม 2 ครั้ง แล้วสำเร็จ data-attempts=2 และ 3 | ผ่าน | 5.0 | [TC-G5-1.gif](../../../evidence/gif/TC-G5-1.gif) |  |
| TC-G5-2 | poison ล้มครบ 3 ครั้งเป็น ERROR รายการอื่นได้ผลครบ | ไม่ผ่าน | 3.9 | [TC-G5-2.gif](gif/TC-G5-2.gif) | Error: expect(received).toEqual(expected) // deep equality |
| TC-G6-1 | งานปกติค้าง 199/200 รับ · 201 ได้ 429 Retry-After 60 · ชุดด่วนยังรับ | ผ่าน | 3.7 | [TC-G6-1.gif](../../../evidence/gif/TC-G6-1.gif) |  |
| TC-G6-2 | P นับทั้งระบบ (2 เขต + PROCESSING) · P + n = 208/209/216/217 ได้ Retry-After 60/120/120/180 | ผ่าน | 3.9 | [TC-G6-2.gif](../../../evidence/gif/TC-G6-2.gif) |  |
| TC-G8-1 | เหตุผล 9 ตัวอักษรถูกปฏิเสธ สถานะไม่เปลี่ยน | ไม่ผ่าน | 18.9 | [TC-G8-1.gif](gif/TC-G8-1.gif) | Error: expect(locator).toHaveAttribute(expected) failed |
| TC-G8-2 | เหตุผล 10 และ 11 ตัวอักษรรับ สถานะเดิมยังอยู่ · แก้ซ้ำได้ประวัติครบ 2 แถว | ไม่ผ่าน | 18.3 | [TC-G8-2.gif](gif/TC-G8-2.gif) | Error: expect(locator).toHaveAttribute(expected) failed |
| TC-G8-3 | staff ไม่เห็นปุ่มแก้ผล และ staff/admin เรียก API แก้ผลได้ 403 | ผ่าน | 4.4 | [TC-G8-3.gif](../../../evidence/gif/TC-G8-3.gif) |  |
| TC-G9-1 | อัตราปกติไม่นับ INVALID/ERROR · NA เมื่อไม่มีข้อมูล · เปลี่ยนตามการแก้ผล | ไม่ผ่าน | 4.2 | [TC-G9-1.gif](gif/TC-G9-1.gif) | Error: expect(received).toMatchObject(expected) |
| TC-G10-1 | สีแดงที่ 59.9 · ไม่แดงที่ 60.0 และ 60.1 | ไม่ผ่าน | 18.9 | [TC-G10-1.gif](gif/TC-G10-1.gif) | Error: expect(received).toBe(expected) // Object.is equality |
| TC-G11-1 | ปุ่มดาวน์โหลด CSV คอลัมน์และตัวเลขตรงกับ report-row | ผ่าน | 6.9 | [TC-G11-1.gif](../../../evidence/gif/TC-G11-1.gif) |  |
| TC-G12-1 | staff2 ไม่เห็นรายการของ U1 | ผ่าน | 6.1 | [TC-G12-1.gif](../../../evidence/gif/TC-G12-1.gif) |  |
| TC-G12-2 | admin1 ส่งงาน ดูผล ดูรายงานไม่ได้ | ผ่าน | 3.6 | [TC-G12-2.gif](../../../evidence/gif/TC-G12-2.gif) |  |
| TC-G12-3 | staff1 เปิด /telemetry และ /report ไม่ได้ | ผ่าน | 3.0 | [TC-G12-3.gif](../../../evidence/gif/TC-G12-3.gif) |  |
| TC-TEL-1 | ส่ง 30 ภาพ upstream 2 กลุ่ม GPU ได้งานทั้งคู่ และ request id อยู่ใน nginx_access.log | ผ่าน | 4.3 | [TC-TEL-1.gif](../../../evidence/gif/TC-TEL-1.gif) |  |
| TC-FO-1 | หยุด mock-ai-1 แล้วส่ง 20 ภาพ ได้ผลครบไม่มี ERROR | ผ่าน | 15.2 | [TC-FO-1.gif](../../../evidence/gif/TC-FO-1.gif) |  |
| TC-ITEM-1 | หน้ารายละเอียดแสดงจำนวน 3 ยี่ห้อ กรอบ และสถานะ · staff เขตอื่นเปิดไม่ได้ | ผ่าน | 5.9 | [TC-ITEM-1.gif](../../../evidence/gif/TC-ITEM-1.gif) |  |
| TC-AI-1 | ซ้อมสคริปต์ฝั่ง GPU แบบออฟไลน์ (เทรน · serving · วัดผล · loadgen · failover) ผ่านทุกข้อ | ผ่าน | 42.0 | [TC-AI-1.gif](../../../evidence/gif/TC-AI-1.gif) |  |
| TC-DASH-1 | Live Training Dashboard โหมด demo มี 4 ช่องและมุมจอครบ | ผ่าน | 6.9 | [TC-DASH-1.gif](../../../evidence/gif/TC-DASH-1.gif) |  |
| TC-R1-1 | a3_f3_s3.jpg (T 9) → ALERT | ผ่าน | 4.1 | [TC-R1-1.gif](../../../evidence/gif/TC-R1-1.gif) |  |
| TC-R1-2 | a4_f3_s3.jpg (T 10) → WARN | ผ่าน | 4.0 | [TC-R1-2.gif](../../../evidence/gif/TC-R1-2.gif) |  |
| TC-R1-3 | a5_f3_s3.jpg (T 11) → WARN | ผ่าน | 4.0 | [TC-R1-3.gif](../../../evidence/gif/TC-R1-3.gif) |  |
| TC-R1-4 | a7_f6_s6.jpg (T 19) → WARN | ผ่าน | 4.0 | [TC-R1-4.gif](../../../evidence/gif/TC-R1-4.gif) |  |
| TC-R1-5 | a8_f6_s6.jpg (T 20) → OK | ไม่ผ่าน | 2.8 | [TC-R1-5.gif](gif/TC-R1-5.gif) | Error: expect(received).toBe(expected) // Object.is equality |
| TC-R1-6 | a9_f6_s6.jpg (T 21) → OK | ผ่าน | 4.1 | [TC-R1-6.gif](../../../evidence/gif/TC-R1-6.gif) |  |
| TC-R2-1 | a12_f12_s0.jpg (N 0) → ALERT | ผ่าน | 4.0 | [TC-R2-1.gif](../../../evidence/gif/TC-R2-1.gif) |  |
| TC-R3-1 | a12_f12_s1.jpg (N 1) → WARN | ผ่าน | 4.0 | [TC-R3-1.gif](../../../evidence/gif/TC-R3-1.gif) |  |
| TC-R3-2 | a12_f12_s2.jpg (N 2) → WARN | ผ่าน | 4.0 | [TC-R3-2.gif](../../../evidence/gif/TC-R3-2.gif) |  |
| TC-R3-3 | a12_f12_s3.jpg (N 3) → OK | ผ่าน | 4.1 | [TC-R3-3.gif](../../../evidence/gif/TC-R3-3.gif) |  |
| TC-R3-4 | a12_f12_s4.jpg (N 4) → OK | ผ่าน | 4.0 | [TC-R3-4.gif](../../../evidence/gif/TC-R3-4.gif) |  |
| TC-R4-1 | a0_f0_s0.jpg (T 0) → INVALID | ผ่าน | 4.0 | [TC-R4-1.gif](../../../evidence/gif/TC-R4-1.gif) |  |
| TC-R4-2 | a1_f0_s0.jpg (T 1 (R1 · R2)) → ALERT | ผ่าน | 4.0 | [TC-R4-2.gif](../../../evidence/gif/TC-R4-2.gif) |  |
| TC-R4-3 | a1_f1_s0.jpg (T 2 (R1 · R2)) → ALERT | ผ่าน | 4.0 | [TC-R4-3.gif](../../../evidence/gif/TC-R4-3.gif) |  |
| TC-R4-4 | a20_f18_s6.jpg (T 44) → OK | ผ่าน | 3.9 | [TC-R4-4.gif](../../../evidence/gif/TC-R4-4.gif) |  |
| TC-R4-5 | a20_f19_s6.jpg (T 45) → OK | ไม่ผ่าน | 2.8 | [TC-R4-5.gif](gif/TC-R4-5.gif) | Error: expect(received).toBe(expected) // Object.is equality |
| TC-R4-6 | a20_f20_s6.jpg (T 46) → INVALID | ผ่าน | 4.1 | [TC-R4-6.gif](../../../evidence/gif/TC-R4-6.gif) |  |
| TC-PRI-1 | a0_f0_s0.jpg (R2 + R4 → G7) → INVALID | ผ่าน | 3.9 | [TC-PRI-1.gif](../../../evidence/gif/TC-PRI-1.gif) |  |
| TC-PRI-2 | a30_f15_s1.jpg (T 46 · N 1 → G7) → INVALID | ผ่าน | 3.9 | [TC-PRI-2.gif](../../../evidence/gif/TC-PRI-2.gif) |  |
| TC-MOCK-1 | cooler.jpg (default a8_f8_s8) → OK | ผ่าน | 4.0 | [TC-MOCK-1.gif](../../../evidence/gif/TC-MOCK-1.gif) |  |

รวม 50 ข้อ · ผ่าน 42 · ไม่ผ่าน 8 · เริ่มรัน 2026-12-16T15:14:16.103Z · ใช้เวลา 306 วินาที
