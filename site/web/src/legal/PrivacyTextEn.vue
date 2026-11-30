<script setup lang="ts">
import { OPERATOR, STORAGE } from './operator'
</script>

<template>
  <div class="flex flex-col gap-6 text-text">
    <p class="text-text-muted">
      This English text is a convenience translation. The German version is the legally binding one.
      <a class="text-accent-text hover:underline" href="/de/privacy" lang="de" hreflang="de"
        >View the German version</a
      >
    </p>

    <p class="text-text-muted">
      In short: this website sets no cookies and therefore shows no cookie banner. If you change the
      colour scheme, your browser keeps that choice in its local storage on your device. Your
      browser loads no third-party services and all content comes from our own server only. We use
      no advertising services. Our server counts page views with our own Umami, which we run on our
      own hardware in Germany, without any script in your browser (see "Visitor statistics with
      Umami").
    </p>

    <section class="flex flex-col gap-4">
      <h2 class="text-xl font-semibold text-text">1. Data protection at a glance</h2>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">General information</h3>
        <p>
          The following notes give a simple overview of what happens to your personal data when you
          visit this website. Personal data is any data that can be used to identify you personally.
          For detailed information on data protection, see the privacy statement below this text.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Data collection on this website</h3>

        <h4 class="font-semibold text-text">
          Who is responsible for data collection on this website?
        </h4>
        <p>
          Data on this website is processed by the website operator. You find the operator's contact
          details in the section "Note on the controller" of this privacy statement.
        </p>

        <h4 class="font-semibold text-text">How do we collect your data?</h4>
        <p>
          On the one hand, your data is collected when you give it to us. This can be data you send
          us by email, for example.
        </p>
        <p>
          Other data is collected automatically by our IT systems when you visit the website. This
          is mainly technical data (for example the web browser, the operating system or the time of
          the page view). This data is collected automatically as soon as you enter this website.
        </p>

        <h4 class="font-semibold text-text">What do we use your data for?</h4>
        <p>
          Part of the data is collected to ensure that the website is provided without errors. We
          also build a pseudonymous visitor statistic from page views (see "Visitor statistics with
          Umami").
        </p>

        <h4 class="font-semibold text-text">What rights do you have regarding your data?</h4>
        <p>
          You have the right at any time to receive information free of charge about the origin,
          recipients and purpose of your stored personal data. You also have the right to request
          that this data is corrected or deleted. If you have given consent to data processing, you
          can withdraw that consent at any time with effect for the future. You also have the right
          to request the restriction of the processing of your personal data under certain
          circumstances. In addition, you have the right to lodge a complaint with the competent
          supervisory authority.
        </p>
        <p>
          You can contact us at any time about this and about further questions on data protection.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Analysis tools and third-party tools</h3>
        <p>
          When you visit this website, the pages you call up are evaluated statistically. This is
          done with the open-source software Umami, which we run ourselves on our own hardware in
          Germany; it sets no cookies, runs no script in your browser and passes no data to third
          parties. We use no advertising services and no third-party tools. You find details in the
          section "Visitor statistics with Umami".
        </p>
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-xl font-semibold text-text">2. Hosting</h2>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Hosting on our own hardware</h3>
        <p>
          We host the content of our website ourselves. The website runs on our own hardware in
          Germany. There is no hosting provider and no processor for the hosting; the data that
          arises when you visit the website (see "Server log files") is processed on this hardware.
        </p>
        <p>
          The operation is based on Art. 6(1)(f) GDPR. We have a legitimate interest in presenting
          our website as reliably and with as little data as possible.
        </p>
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-xl font-semibold text-text">
        3. General information and mandatory information
      </h2>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Data protection</h3>
        <p>
          The operators of these pages take the protection of your personal data very seriously. We
          treat your personal data as confidential and in accordance with the statutory data
          protection regulations and this privacy statement.
        </p>
        <p>
          When you use this website, various personal data is collected. Personal data is data that
          can be used to identify you personally. This privacy statement explains which data we
          collect and what we use it for. It also explains how and for what purpose this happens.
        </p>
        <p>
          Please note that data transmission on the internet (for example communication by email)
          can have security gaps. Complete protection of data against access by third parties is not
          possible.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 id="responsible" class="text-lg font-semibold text-text">Note on the controller</h3>
        <p>The controller for data processing on this website is:</p>
        <p>
          {{ OPERATOR.name }}<br />
          {{ OPERATOR.street }}<br />
          {{ OPERATOR.postalCode }} {{ OPERATOR.city }}, {{ OPERATOR.country }}
        </p>
        <p>
          Phone:
          <a class="text-accent-text hover:underline" :href="OPERATOR.phoneHref">{{
            OPERATOR.phone
          }}</a><br />
          Email:
          <a class="text-accent-text hover:underline" :href="`mailto:${OPERATOR.email}`">{{
            OPERATOR.email
          }}</a>
        </p>
        <p>
          The controller is the natural or legal person who alone or jointly with others decides on
          the purposes and means of the processing of personal data (for example names, email
          addresses or similar).
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Storage period</h3>
        <p>
          Unless a more specific storage period is stated in this privacy statement, your personal
          data stays with us until the purpose of the data processing no longer applies. If you
          assert a legitimate request for deletion or withdraw your consent to data processing, your
          data will be deleted, unless we have other legally permissible reasons for storing your
          personal data (for example retention periods under tax or commercial law); in the latter
          case the deletion takes place once these reasons no longer apply.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">
          General information on the legal bases of data processing on this website
        </h3>
        <p>
          If you have consented to data processing, we process your personal data on the basis of
          Art. 6(1)(a) GDPR or Art. 9(2)(a) GDPR, where special categories of data under Art. 9(1)
          GDPR are processed. In the case of explicit consent to the transfer of personal data to
          third countries, the data processing is also based on Art. 49(1)(a) GDPR. If you have
          consented to the storage of cookies or to access to information in your end device (for
          example via device fingerprinting), the data processing is additionally based on Section
          25(1) TDDDG. You can withdraw consent at any time. If your data is required to perform a
          contract or to carry out pre-contractual measures, we process your data on the basis of
          Art. 6(1)(b) GDPR. We also process your data where this is required to comply with a legal
          obligation, on the basis of Art. 6(1)(c) GDPR. Data processing can also be based on our
          legitimate interest under Art. 6(1)(f) GDPR. The following paragraphs of this privacy
          statement inform you about the legal bases that apply in each case.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Recipients of personal data</h3>
        <p>
          In the course of our business activities we work with various external parties. In some
          cases this also requires transferring personal data to these external parties. We pass on
          personal data to external parties only if this is required to perform a contract, if we
          are legally obliged to do so (for example passing data to tax authorities), if we have a
          legitimate interest in the transfer under Art. 6(1)(f) GDPR, or if another legal basis
          permits the transfer. When we use processors, we pass on personal data of our customers
          only on the basis of a valid data processing agreement. In the case of joint processing, a
          joint processing agreement is concluded.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">
          Withdrawal of your consent to data processing
        </h3>
        <p>
          Many data processing operations are only possible with your explicit consent. You can
          withdraw consent you have already given at any time. The lawfulness of the data processing
          carried out before the withdrawal remains unaffected.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">
          Right to object to data collection in special cases and to direct advertising (Art. 21
          GDPR)
        </h3>
        <p class="uppercase">
          If data processing is based on Art. 6(1)(e) or (f) GDPR, you have the right to object to
          the processing of your personal data at any time on grounds relating to your particular
          situation; this also applies to profiling based on these provisions. You find the legal
          basis on which processing is based in this privacy statement. If you object, we will no
          longer process the personal data concerned, unless we can demonstrate compelling
          legitimate grounds for the processing that override your interests, rights and freedoms,
          or the processing serves to establish, exercise or defend legal claims (objection under
          Art. 21(1) GDPR).
        </p>
        <p class="uppercase">
          If your personal data is processed for direct advertising, you have the right to object at
          any time to the processing of personal data concerning you for the purpose of such
          advertising; this also applies to profiling to the extent that it is related to such
          direct advertising. If you object, your personal data will no longer be used for direct
          advertising (objection under Art. 21(2) GDPR).
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">
          Right to lodge a complaint with the competent supervisory authority
        </h3>
        <p>
          In the event of violations of the GDPR, data subjects have the right to lodge a complaint
          with a supervisory authority, in particular in the Member State of their habitual
          residence, place of work or the place of the alleged violation. The right to lodge a
          complaint applies without prejudice to any other administrative or judicial remedies.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Right to data portability</h3>
        <p>
          You have the right to have data that we process automatically on the basis of your consent
          or in performance of a contract handed over to you or to a third party in a common,
          machine-readable format. If you request the direct transfer of the data to another
          controller, this will only be done where technically feasible.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Access, correction and deletion</h3>
        <p>
          Within the scope of the applicable statutory provisions, you have the right at any time to
          free information about your stored personal data, its origin and recipients and the
          purpose of the data processing, and where applicable a right to correction or deletion of
          this data. You can contact us at any time about this and about further questions on
          personal data.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Right to restriction of processing</h3>
        <p>
          You have the right to request the restriction of the processing of your personal data. You
          can contact us at any time about this. The right to restriction of processing applies in
          the following cases:
        </p>
        <ul class="flex list-disc flex-col gap-2 pl-6">
          <li>
            If you dispute the accuracy of your personal data stored by us, we usually need time to
            check this. For the duration of the check, you have the right to request the restriction
            of the processing of your personal data.
          </li>
          <li>
            If the processing of your personal data was or is unlawful, you can request the
            restriction of processing instead of deletion.
          </li>
          <li>
            If we no longer need your personal data, but you need it to exercise, defend or assert
            legal claims, you have the right to request the restriction of processing instead of
            deletion.
          </li>
          <li>
            If you have lodged an objection under Art. 21(1) GDPR, your interests and ours must be
            weighed against each other. As long as it is not yet clear whose interests prevail, you
            have the right to request the restriction of the processing of your personal data.
          </li>
        </ul>
        <p>
          If you have restricted the processing of your personal data, this data may, apart from
          being stored, only be processed with your consent or to establish, exercise or defend
          legal claims or to protect the rights of another natural or legal person or for reasons of
          important public interest of the European Union or a Member State.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">SSL or TLS encryption</h3>
        <p>
          For security reasons and to protect the transmission, for example of your browser's
          requests to us, this site uses SSL or TLS encryption. You recognise an encrypted
          connection by the browser's address bar changing from "http://" to "https://" and by the
          lock symbol in your browser bar.
        </p>
        <p>
          When SSL or TLS encryption is active, the data you send to us cannot be read by third
          parties.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Objection to advertising emails</h3>
        <p>
          We hereby object to the use of contact details published under the imprint obligation for
          sending advertising and information material that was not expressly requested. The
          operators of these pages expressly reserve the right to take legal action in the event of
          unsolicited advertising, for example through spam emails.
        </p>
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-xl font-semibold text-text">4. Data collection on this website</h2>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Cookies</h3>
        <p>
          This website sets no cookies. Switching the language with the link in the header stores
          nothing either: the language follows from the address of the page. If your browser
          nevertheless sends a cookie named <code>{{ STORAGE.languageCookie }}</code>, our server
          reads it only to send you to the page in that language when you call the start address or
          the addresses of the imprint and the privacy statement without a language (/imprint and
          /privacy). This website does not set this cookie, and the server uses it for nothing else.
          It serves no recognition and no statistics.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Local storage (colour scheme)</h3>
        <p>
          When you choose the colour scheme with the switch in the header (light, dark or like the
          system), your browser keeps this choice in local storage (localStorage) on your device,
          under the key "{{ STORAGE.themeKey }}". On your next visit, your browser reads the choice
          from there. The choice is not sent to our server. You can delete it in your browser
          settings. Beyond this, we store no further information in your end device, access no
          information stored there and use no device fingerprinting in the browser.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Server log files</h3>
        <p>
          On every call of this website, our application (our web server) automatically writes a log
          line, the application's access log. It records:
        </p>
        <ul class="flex list-disc flex-col gap-2 pl-6">
          <li>time of the request</li>
          <li>
            IP address in full. Behind the upstream ingress this is the address the ingress reports
            as yours.
          </li>
          <li>
            a random request ID assigned by our server, which links the log lines of a single
            request
          </li>
          <li>request method (for example GET)</li>
          <li>
            what was requested, as an internal pattern: for a page view, which page in which
            language (for example "the imprint in German"), for all other requests the kind of
            request (for example a style or image file or the sitemap). Never the complete address
            called with all the parameters it contains
          </li>
          <li>HTTP status code and amount of data transferred</li>
          <li>processing time of the request</li>
        </ul>
        <p>
          The application's access log does not record the browser type of your device (user agent)
          or any referrer URL.
        </p>
        <p>
          In addition, the upstream ingress (the reverse proxy through which your request reaches
          our application) automatically collects and stores information that your browser sends to
          us in its own access log. This is:
        </p>
        <ul class="flex list-disc flex-col gap-2 pl-6">
          <li>IP address</li>
          <li>date and time of the server request</li>
          <li>
            request line (page or file called, with any parameters, request method and protocol
            version)
          </li>
          <li>HTTP status code and amount of data transferred</li>
          <li>browser type and version and operating system used (user agent)</li>
          <li>referrer URL, if your browser sends it</li>
        </ul>
        <p>This data is not merged with other data sources.</p>
        <p>
          This data is collected on the basis of Art. 6(1)(f) GDPR. The website operator has a
          legitimate interest in the technically error-free presentation, the security and the
          optimisation of its website and in defending against abuse - for this the server log files
          must be recorded. We process the log data to ensure the operation of the website, to
          analyse errors and to defend against abuse. We have weighed this interest against your
          rights and interests; the data is limited to what is necessary for this.
        </p>
        <p>
          Both log files, the application's access log and the ingress log, are kept for a limited
          time only and are deleted automatically after 30 days at the latest. The only exception to
          these 30 days: log files whose further retention is necessary as evidence are excluded
          from deletion until the incident in question has been finally resolved.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Rate limiting</h3>
        <p>
          To protect our website from overload and abuse, we limit how many requests a single IP
          address can send us within a short time. For this, our server counts for each address how
          many requests arrived shortly before; if an address sends too many requests, further
          requests from it are rejected for a short time. For IPv6, it counts per network, by the
          first 64 bits of the address.
        </p>
        <p>
          This counter exists only in the working memory of our server. It is not written to disk
          and not passed to third parties. As soon as an address sends no further requests for a
          while, our server discards the counter automatically; no retention beyond that takes
          place.
        </p>
        <p>
          This rate limiting applies to requests to this website: to page views, to the associated
          style and image files, to the files that search engines read, and to requests to addresses
          that do not exist on this website. Requests with an invalidly formed address are not
          counted (for example with an encoded slash, with a percent sign, with a backslash, with
          encoded dots or with a name that starts with a dot, such as .hidden). Our server answers
          them immediately with "not found"; they appear only in the access log.
        </p>
        <p>
          The processing is based on Art. 6(1)(f) GDPR. We have a legitimate interest in protecting
          our website from overload and abusive access.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 id="umami" class="text-lg font-semibold text-text">Visitor statistics with Umami</h3>
        <p>
          To understand which content of our website is read and how visitors find us, we create a
          visitor statistic with the open-source software Umami. We run Umami ourselves on our own
          hardware in Germany (see "Hosting on our own hardware"). Our website counts page views on
          the server with Umami; the data is not passed to third parties.
        </p>
        <p>
          Umami does not run in your browser: no script is loaded, no cookie is set and nothing is
          stored on or read from your end device. Instead, our web server reports the calls of a
          page to Umami, with the information your browser sends us on the call anyway:
        </p>
        <ul class="flex list-disc flex-col gap-2 pl-6">
          <li>
            the page called, as the route pattern of the website, not as the requested path and
            without attached parameters (without a page title)
          </li>
          <li>
            origin of the referrer URL (protocol, domain and where applicable port, without path and
            parameters), if you come from another website and your browser sends it
          </li>
          <li>preferred language of your browser</li>
          <li>browser type and version and operating system used (user agent)</li>
          <li>
            IP address, shortened to the /24 network (IPv4) or /48 network (IPv6); Umami does not
            receive the complete IP address
          </li>
          <li>the host name of this website and the ID of the website in Umami</li>
        </ul>
        <p>
          From the shortened IP address, Umami determines country, region and city. From the
          shortened IP address, user agent, a secret key and the current month, Umami builds a
          pseudonymous identifier to group the page views of one visit; the identifier changes every
          month. Umami does not store the IP address and the complete user agent, only the
          information derived from them (country, region, city, browser, operating system) together
          with the pseudonymous identifier. There is no merging with other data and no
          identification of individual visitors.
        </p>
        <p>
          A view is counted after an HTML page was delivered successfully, also when your browser
          only has a cached page revalidated and our server answers "not modified". Redirects, error
          pages and files such as scripts, images and the sitemap are not counted. Also not recorded
          are calls where your browser sends the "Do Not Track" (DNT) or "Global Privacy Control"
          (GPC) signal, calls that your browser only preloads, calls that your browser marks as
          something other than a page view (for example fetches by a script or in an embedded
          frame), calls by bots and requests from private address ranges.
        </p>
        <p>
          The statistics data is deleted automatically after 14 months. It then remains in the
          database backups for up to 15 more days.
        </p>
        <p>
          The processing is based on Art. 6(1)(f) GDPR. We have a legitimate interest in evaluating
          the use of our website statistically to improve our offer, without passing data of our
          visitors to third parties. We count to understand how the website is used. We have weighed
          this interest against your rights and interests; the data is limited to what is necessary
          for this. You can object to the processing at any time by turning on "Do Not Track" or
          "Global Privacy Control" in your browser, or by contacting us.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Inquiry by email or phone</h3>
        <p>
          If you contact us by email or phone, your inquiry including all personal data arising from
          it (name, phone number, inquiry) is stored and processed by us for the purpose of handling
          your request. We do not pass this data on without your consent.
        </p>
        <p>
          This data is processed on the basis of Art. 6(1)(b) GDPR if your inquiry is related to the
          performance of a contract or is necessary to carry out pre-contractual measures. In all
          other cases the processing is based on our legitimate interest in the effective handling
          of the inquiries sent to us (Art. 6(1)(f) GDPR) or on your consent (Art. 6(1)(a) GDPR) if
          it was requested; consent can be withdrawn at any time.
        </p>
        <p>
          The data you send us in inquiries stays with us until you ask us to delete it, withdraw
          your consent to storage, or the purpose for storing the data no longer applies (for
          example after your request has been handled). Mandatory statutory provisions, in
          particular statutory retention periods, remain unaffected.
        </p>
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-xl font-semibold text-text">5. Links to other websites</h2>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Links to other providers</h3>
        <p>
          On this website we link to the source code of gitcd on GitHub. The documentation may
          contain further links to other websites.
        </p>
        <p>
          These are plain links. Plugins, "Like" buttons or other elements of these services are not
          embedded on our website, so no data is passed to these providers when you visit our
          website. Only when you click a link are you sent on to the page of the provider in
          question; from then on its privacy provisions apply. For GitHub you find them here:
          <a
            class="text-accent-text hover:underline"
            href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement"
            target="_blank"
            rel="noopener noreferrer"
            >GitHub</a
          >.
        </p>
        <p>
          The links for the phone number and the email address open the phone or mail application of
          your device. This website passes no data in doing so.
        </p>
      </div>
    </section>
  </div>
</template>
