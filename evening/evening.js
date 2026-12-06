(function () {
  var frame = document.querySelector(".film-frame");
  var video = document.getElementById("eveningFilm");
  var sound = document.getElementById("filmSound");
  var end = document.getElementById("eveningEnd");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var started = false;

  function reveal(fromEnd) {
    if (!end) return;
    end.classList.add(fromEnd ? "is-ended" : "is-shown");
    if (fromEnd) {
      end.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    }
  }

  function preview() {
    if (started || reduce) return;
    video.loop = true;
    video.muted = true;
    video.controls = false;
    var attempt = video.play();
    if (attempt && attempt.catch) attempt.catch(function () {});
  }

  function rest() {
    if (started || video.paused) return;
    video.pause();
  }

  function begin(event) {
    if (event) event.preventDefault();
    if (started) return;
    started = true;
    video.loop = false;
    video.muted = false;
    video.controls = true;
    sound.hidden = true;
    try { video.currentTime = 0; } catch (err) {}
    var attempt = video.play();
    if (attempt && attempt.catch) attempt.catch(function () {});
  }

  sound.addEventListener("click", begin);
  video.addEventListener("click", function (event) {
    if (started) return;
    begin(event);
  });

  video.addEventListener("ended", function () {
    if (!started) return;
    reveal(true);
  });

  if ("IntersectionObserver" in window) {
    var filmWatch = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) preview();
        else rest();
      });
    }, { threshold: 0.4 });
    filmWatch.observe(frame);

    var endWatch = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) reveal(false);
      });
    }, { threshold: 0.6 });
    endWatch.observe(end);
  } else {
    reveal(false);
  }
})();
