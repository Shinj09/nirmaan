import { Link } from "react-router-dom";

// Put your real contact email here before you share NIRMAAN with other people.
const CONTACT_EMAIL = "nirmaan.support@gmail.com";

export default function Privacy() {
  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-2xl mx-auto bg-white border rounded-xl p-6 space-y-5 text-sm leading-relaxed text-slate-800">
        <h1 className="text-2xl font-bold">Privacy notice</h1>
        <p className="text-xs text-slate-500">Last updated: December 2026</p>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">Who this applies to</h2>
          <p>
            NIRMAAN provides the software that local businesses and schools use to run their websites and their daily
            work. Each website belongs to a business (&quot;the store&quot;) or a school. When you order from a store,
            send an enquiry, apply to a school or use a school&apos;s parent portal, you share your details with that
            store or school, and NIRMAAN keeps them safe on its behalf.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">What we collect when you place an order</h2>
          <p>
            Your name, phone number, delivery address, an optional note, and the items and total of your order. We do not
            collect card details. You agree on payment with the store on WhatsApp, or pay the store directly. To stop fake
            orders we keep a scrambled form of your internet address for about 2 days. If you tell the store about a
            payment, we keep what you send: the transaction number, amount, way to pay, note and screenshot. A
            screenshot can show your name and account, so hide what the store does not need. It is stored privately:
            only the people of that store who check payments can open it. It stays with the order as proof. Your order
            has a secret link: anyone who has it can see the items, total, status and transaction number, but not your
            name, phone number, address or screenshot.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">Why we collect it</h2>
          <p>So the store can prepare your order, deliver it and contact you about it.</p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">Who can see it</h2>
          <p>
            The store and its staff can see your order details. The technical services that run NIRMAAN (Supabase for the
            database and Cloudflare for hosting) process the data so the website works. We do not sell your information.
            Your name, phone number, address, note and the items you ordered are never sent to AI services. If the store
            uses the assistant in its dashboard, your order&apos;s number, total, status and time can be sent to
            Google&apos;s Gemini service, without your name or contact details.
          </p>
          <p>
            Some stores have a chat bot on their website. What you type there, the items in your cart and the store&apos;s
            public information go to Google&apos;s Gemini service to write the answer. Phone numbers and email addresses
            are taken out first, but an address or a name you type is not recognised, so please keep those for the order
            form. NIRMAAN does not store the chat, and the store cannot read it. To stop misuse we keep only a scrambled
            form of your internet address with the time of each message, for about 2 days.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">When you send an enquiry</h2>
          <p>
            A website&apos;s enquiry form sends your name, phone number, email if you give it, the subject, your message
            and, if the form asks, the time that suits you, to that business. The business and its team can see them. If
            the business uses the assistant in its dashboard, the subjects of its latest enquiries can be sent to
            Google&apos;s Gemini service to answer the owner&apos;s questions, so please keep personal details out of
            the subject. Your name, phone number, email and message are not sent.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">When you book a time at a salon</h2>
          <p>
            The booking page sends your name, phone number, the service, the day and time you choose and an optional note
            to that salon. The salon&apos;s team can see them; other visitors only see which times are free. To stop
            spam, a salon accepts at most 3 online requests a day from the same phone number. The salon keeps a booking
            until it deletes it. Bookings are never sent to AI services. The booking page also shows the names the salon
            chooses to publish for the staff who take bookings.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">Staff lists</h2>
          <p>
            A business can keep a list of its staff with each person&apos;s name, position, phone number and daily
            attendance and, if it adds them, a photo, the date they joined and notes. It can invite them to log in with
            their own account. Staff photos are stored privately, and only the business&apos;s own team can open
            them. The assistant in the dashboard can send
            the staff list (names, positions and the class each class teacher leads) with today&apos;s attendance to
            Gemini, as described under &quot;Store and school owners&quot; below. It does not send phone numbers, photos
            or notes.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">Schools, students and parents</h2>
          <p>
            A school keeps records about its students: name, class, section, roll number, the guardian&apos;s name and
            phone number, the date they joined and notes if the school adds them, and attendance, marks and report
            cards. The
            school&apos;s owner and the staff it invites use them to run the school. A parent connects to their own child
            with a code from the school, and then sees only that child&apos;s attendance, marks, report cards, fees,
            notices and the school calendar.
          </p>
          <p>
            <strong>Alerts on your phone.</strong> If you turn on alerts, we keep the address your browser gives us for
            that device, and the alert passes through your browser&apos;s own message service (for example Google&apos;s or
            Apple&apos;s). Fee reminders name the school and the bill&apos;s period, never the child. Turn them off on the same page.
          </p>
          <p>
            <strong>Admission applications.</strong> When you apply through a school&apos;s online form, we collect what
            the form asks: the child&apos;s name, date of birth, gender, the class applied for and previous school, and
            your name, relationship to the child, phone number, email if you give it, address and message. There are no
            file uploads. Only the school&apos;s owner and admins can see applications, not teachers. To stop spam, a
            school accepts at most 3 applications a day from the same phone number. If the child is enrolled, the
            school&apos;s student list receives the child&apos;s name and class and your name and phone number. The
            school keeps an application until it deletes it.
          </p>
          <p>
            <strong>Chats.</strong> Messages and photos are seen only by the people in that chat: the staff room by the
            school&apos;s team, a class chat by that class&apos;s teachers and the school&apos;s owner and admins, and a
            parent&apos;s chat by that parent, the child&apos;s class teacher and the school&apos;s owner and admins.
            Photos are stored privately, and only people who can read the message can open them. The sender can delete
            a message only within 10 minutes. The owner and admins can hide a message, which keeps it but shows it only
            to them. If the school deletes a class or a student from its records, that class&apos;s chat or that
            student&apos;s parent chats are deleted too.
          </p>
          <p>
            <strong>Fees.</strong> The school records the fees it charges and the payments it receives, and prints
            receipts. NIRMAAN does not take payments. Only the school&apos;s owner and admins and the child&apos;s own
            parents can see a child&apos;s fees, not teachers. Bills and payments cannot be edited or deleted: a wrong
            bill is cancelled, and a wrong payment is voided with a reason, so the history stays complete.
          </p>
          <p>
            <strong>Lists read from photos.</strong> A school&apos;s owner can switch on reading photos of student lists, marks
            sheets, attendance registers and class routines. It is off until they do. While it is on, each photo the
            school&apos;s team chooses goes to Google&apos;s Gemini service, which reads everything visible on it, including
            children&apos;s names, guardians&apos; names and phone numbers. The name of the subject and test, or the day, is
            sent with it, but not the school&apos;s own list. NIRMAAN does not keep the photo; only the lines a person
            checks and saves are kept. The school should tell parents before it uses this. The owner can switch it off at any time.
          </p>
          <p>Apart from such a photo, students&apos; names and details, admission applications, chats and fee records are never sent to AI services.</p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">A business&apos;s customer list</h2>
          <p>
            A business sees the orders, bookings and enquiries that came with the same phone number together, as one
            customer. Its owner and admins can add your name, email and a note. Other businesses never see this list, and
            it is not sent to AI services. Ask the business if you want to know or remove what it wrote about you.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">Store and school owners</h2>
          <p>
            If you create a store or a school, we keep your email address and your business details. Your password is handled by our
            login provider, and we never see it. When you sign up, the business name and description you type go to Google&apos;s Gemini service only if our own word list cannot tell what kind of business it is; phone numbers and email addresses are taken out first. The AI builder sends your business&apos;s name, type, location and description, the messages you type to it, up to 20 of your item names, any menu text you paste, the address of an example website you give it (Google opens that page itself) and any photos or screenshots you add to Google&apos;s Gemini service, to write website text and to read menus you paste or photograph. The assistant in your dashboard also uses Gemini: to answer questions it sends the messages and photos of whoever uses it (you or your staff), your business&apos;s name, type and location, your item names, prices and categories and which are sold out, your latest order numbers, totals, statuses and times, the type, subject, status and time of your latest enquiries, and your staff list (names, positions and the class each class teacher leads) with today&apos;s attendance. It never sends customers&apos; names, phone numbers or addresses, and for students it sends only how many are present in each class. If you send the assistant a photo of your day book, Gemini reads everything on that page, including names written there, so cover what it should not see. NIRMAAN does not keep that photo; only the lines you check and save are kept, in your books. Day books are not read for schools. The assistant on our home page also sends visitors&apos; questions to Gemini, so please do not type personal details into it. For that assistant we keep only a scrambled form of your internet address, for about 3 days, to stop misuse.
          </p>
          <p>
            We keep the last 30 published versions of your website so you can go back to one. A preview link shows your
            unpublished draft to anyone who has the link until you switch it off, and asks search engines not to list it.
          </p>
          <p>
            <strong>Official details and your phone.</strong> You can save your registered name, registration, PAN and
            licence numbers, address and a contact person, to have them ready for a payment company. Only the
            business&apos;s owner and admins can see them. Your website shows the official details only if you switch
            that on, and never shows the contact person. Your own phone number is seen only by you. We do not ask for
            citizenship numbers or photos of identity papers. If you tap &quot;use this place&quot; for the map, your
            phone&apos;s location at that moment becomes your business&apos;s place on its public website.
          </p>
          <p>
            <strong>Activity log.</strong> For each store or school we note who changed the team, payment settings,
            profile or website, who deleted an order and who voided a fee receipt, and when. The owner and admins can
            see it. Entries are deleted after one year, and a deleted account&apos;s name disappears from them.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">How long we keep it</h2>
          <p>
            Stores and schools keep orders, enquiries, applications and student records for as long as they need them to
            run their business or school. You can ask them to delete your details. Some records stay by design: the app
            does not let anyone delete a school&apos;s bills and payments, which are its money history, and the sender
            of a chat message can delete it only within 10 minutes.
          </p>
          <p>
            <strong>Deleting your account.</strong> You can <Link to="/delete-account" className="underline">delete your
            NIRMAAN account</Link> yourself at any time. That removes your login, your name, your phone alerts and the chat
            messages and photos you sent. If you own a store or school here, all of it goes too: the website, orders,
            bookings, people, fees and photos. Records that a store or school you do not own keeps for itself, such as a
            fee receipt or its staff list, stay with that store or school. Safety copies of the database can keep deleted
            data until those copies are replaced.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">Questions or requests</h2>
          <p>
            Ask the store or school directly
            {CONTACT_EMAIL ? (
              <>
                , or contact NIRMAAN at{" "}
                <a className="underline" href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
              </>
            ) : null}
            .
          </p>
        </section>

        <Link to="/" className="underline">Back to home</Link>
      </div>
    </main>
  );
}