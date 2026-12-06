const SKIN_SHADOW = "rgba(78, 44, 43, 0.22)";

function block(ctx, x, y, width, height, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
}

const pixelClamp = (value, min, max) => Math.max(min, Math.min(max, value));

function actionPose(time, start, holdEnd, duration) {
  if (time <= start) return 0;
  if (time < start + 0.055) {
    const progress = (time - start) / 0.055;
    return 1 - (1 - progress) * (1 - progress);
  }
  if (time <= holdEnd) return 1;
  return pixelClamp(1 - (time - holdEnd) / Math.max(0.01, duration - holdEnd), 0, 1);
}

function outlineRect(ctx, x, y, width, height, fill, outline = "#171b33", thickness = 2) {
  block(ctx, x, y, width, height, outline);
  block(ctx, x + thickness, y + thickness, width - thickness * 2, height - thickness * 2, fill);
}

function drawPixelRose(ctx, x, y, size = 1, color = "#d84f76") {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(size, size);
  block(ctx, -1, 2, 2, 15, "#36553d");
  block(ctx, -6, 8, 6, 2, "#426a49");
  block(ctx, -7, 6, 3, 3, "#5d8c62");
  block(ctx, 1, 12, 6, 2, "#426a49");
  block(ctx, 4, 10, 3, 3, "#5d8c62");
  block(ctx, -6, -5, 6, 5, "#67293d");
  block(ctx, 2, -5, 6, 5, "#67293d");
  block(ctx, -5, -8, 4, 4, "#8e304e");
  block(ctx, 3, -8, 4, 4, "#8e304e");
  block(ctx, -6, -2, 13, 7, "#6f2942");
  block(ctx, -4, -5, 9, 7, color);
  block(ctx, -1, -6, 4, 4, "#ff9ab0");
  block(ctx, -2, -2, 5, 4, "#bd355a");
  ctx.restore();
}

function drawGroundShadow(ctx, x, y, width, alpha = 0.24) {
  ctx.save();
  ctx.globalAlpha = alpha;
  block(ctx, x - width / 2, y - 3, width, 5, "#111526");
  block(ctx, x - width / 2 + 5, y + 2, width - 10, 3, "#111526");
  ctx.restore();
}

function drawShoe(ctx, x, y, color, facing) {
  block(ctx, x, y, 11, 5, "#181a2c");
  block(ctx, x + (facing > 0 ? 3 : 0), y, 8, 3, color);
}

function drawLegs(ctx, char, state, walkFrame, facing) {
  const moving = state === "walk";
  const stride = moving ? Math.sin(walkFrame) : 0;
  const liftLeft = moving ? Math.max(0, Math.cos(walkFrame)) * 2 : 0;
  const liftRight = moving ? Math.max(0, -Math.cos(walkFrame)) * 2 : 0;
  const legOffset = stride * 4;
  const jumping = state === "jump";
  const crouch = state === "guard";
  const lunge = state === "heavy" ? 2 : state === "dash" ? 4 : 0;
  const pant = char.id === "xuzhi" ? "#454660" : "#29304d";
  const shoe = char.id === "zhouye"
    ? "#ffe173"
    : char.id === "xiaopan"
      ? "#72c9ef"
      : char.id === "xiaoli"
        ? "#2c2634"
      : char.id === "xiaoming"
          ? "#182038"
        : char.id === "xiaoshao"
            ? "#ef9bc1"
            : char.id === "xiaoji" || char.id === "xiaowei"
              ? "#4b3429"
              : char.id === "xiaomei"
                ? "#e6b83b"
                : char.id === "xiaoyue"
                  ? "#ffe368"
              : char.id === "xiaolei"
                  ? "#25222d"
                : char.id === "xiaoxi"
                    ? "#f8f5ea"
                    : char.id === "xiaowang"
                      ? "#dffcff"
                    : char.id === "xiaoyi"
                      ? "#5b6170"
                    : char.id === "xiaodong"
                      ? "#d15b63"
                    : "#f2eee7";
  const baseY = jumping ? -5 : crouch ? 3 : 0;

  block(ctx, -7 - legOffset * 0.48, -15 + baseY - liftLeft, 6, 15 - baseY + liftLeft, pant);
  block(ctx, 2 + legOffset * 0.48 + lunge, -15 + baseY - liftRight, 6, 15 - baseY + liftRight, pant);
  block(ctx, -7, -16, 6, 4, pant);
  block(ctx, 2 + lunge, -16, 6, 4, pant);
  drawShoe(ctx, -8 - legOffset * 0.48, -1 + baseY - liftLeft, shoe, facing);
  drawShoe(ctx, 2 + legOffset * 0.48 + lunge, -1 + baseY - liftRight, shoe, facing);
}

function drawTorso(ctx, char, state, facing, stateTimer = 0, vy = 0) {
  const lightStrike = actionPose(stateTimer, 0.045, 0.17, 0.29);
  const heavyStrike = actionPose(stateTimer, 0.12, 0.33, 0.55);
  const heavyWindup = state === "heavy" && stateTimer < 0.13
    ? pixelClamp(stateTimer / 0.13, 0, 1)
    : 0;
  const lean = state === "light"
    ? 1 + lightStrike * 3
    : state === "heavy"
      ? -2 * heavyWindup + heavyStrike * 8
      : state === "dash"
        ? 8
        : state === "hurt"
          ? -4
          : state === "jump"
            ? pixelClamp(vy / 900, -2, 2)
            : 0;
  const crouch = state === "guard";
  const torsoY = (crouch ? -44 : -47) + (state === "jump" ? -1 : 0);
  ctx.save();
  ctx.translate(lean, 0);
  outlineRect(ctx, -10, torsoY, 20, 25, char.jacket, "#171b33", 2);
  block(ctx, -8, torsoY + 3, 2, 18, "#f1ebdd");
  block(ctx, -3, torsoY + 2, 6, 7, char.skin);
  block(ctx, -2, torsoY + 9, 4, 3, char.accent);
  block(ctx, -9, torsoY + 18, 18, 4, char.accent);
  block(ctx, -7, torsoY + 22, 14, 2, "#252a44");
  if (char.id === "lincheng") {
    block(ctx, 5, torsoY + 17, 3, 3, "#ffdf6e");
  }
  if (char.id === "zhouye") {
    block(ctx, -10, torsoY + 8, 3, 9, "#eff3f6");
    block(ctx, 7, torsoY + 8, 3, 9, "#eff3f6");
  }
  if (char.id === "xuzhi") {
    block(ctx, 5, torsoY + 3, 3, 6, "#6bd88b");
    block(ctx, 6, torsoY + 9, 1, 10, "#343950");
  }
  if (char.id === "xiaopan") {
    block(ctx, -4, torsoY + 3, 8, 3, "#f8f5e9");
    block(ctx, -1, torsoY + 5, 3, 3, "#63bfe7");
    block(ctx, 7, torsoY + 15, 5, 7, "#202b42");
    block(ctx, 8, torsoY + 16, 3, 4, "#f8fbff");
    block(ctx, 8, torsoY + 17, 1, 1, "#1a2035");
  }
  if (char.id === "xiaoli") {
    block(ctx, -5, torsoY + 3, 10, 3, "#f6f0fa");
    block(ctx, -3, torsoY + 5, 6, 4, "#9a6bcf");
    block(ctx, -11, torsoY + 9, 22, 1, "#30263e");
    block(ctx, -13, torsoY + 10, 3, 6, "#40334f");
    block(ctx, 10, torsoY + 10, 3, 6, "#40334f");
  }
  if (char.id === "xiaoming") {
    block(ctx, -4, torsoY + 3, 8, 3, "#f1f5fb");
    block(ctx, -2, torsoY + 5, 4, 8, "#172c52");
    block(ctx, -10, torsoY + 7, 3, 12, "#7ed8ff");
    block(ctx, 7, torsoY + 7, 3, 12, "#7ed8ff");
    block(ctx, 5, torsoY + 16, 7, 8, "#e8dfc4");
    block(ctx, 6, torsoY + 18, 5, 1, "#5c6282");
    block(ctx, 6, torsoY + 21, 5, 1, "#5c6282");
  }
  if (char.id === "xiaoshao") {
    block(ctx, -5, torsoY + 3, 10, 3, "#fff7fb");
    block(ctx, -4, torsoY + 5, 8, 4, "#dc557f");
    block(ctx, 6, torsoY + 15, 6, 7, "#f7d3e4");
    block(ctx, 8, torsoY + 16, 2, 2, "#e26393");
    block(ctx, 7, torsoY + 18, 2, 2, "#e26393");
    block(ctx, 10, torsoY + 18, 2, 2, "#e26393");
  }
  if (char.id === "xiaoji") {
    block(ctx, -3, torsoY + 4, 6, 9, "#e3bf61");
    block(ctx, 5, torsoY + 15, 9, 10, "#d7aa62");
    block(ctx, 7, torsoY + 18, 5, 4, "#8f633a");
  }
  if (char.id === "xiaowei") {
    block(ctx, -4, torsoY + 4, 8, 5, "#d8b878");
    block(ctx, 6, torsoY + 15, 6, 7, "#cfad72");
    block(ctx, 8, torsoY + 17, 2, 2, "#5f4634");
    block(ctx, 8, torsoY + 20, 2, 1, "#5f4634");
  }
  if (char.id === "xiaowei2") {
    block(ctx, -3, torsoY + 3, 6, 11, "#f1edf0");
    block(ctx, -1, torsoY + 5, 3, 9, "#15151b");
    block(ctx, 7, torsoY + 11, 5, 5, "#b82f55");
    block(ctx, 9, torsoY + 9, 3, 3, "#ec6a91");
    block(ctx, 8, torsoY + 20, 7, 2, "#3b3038");
  }
  if (char.id === "xiaomei") {
    block(ctx, -4, torsoY + 3, 8, 4, "#fbf4d6");
    block(ctx, -3, torsoY + 5, 6, 3, "#61bcc0");
    block(ctx, 7, torsoY + 13, 5, 10, "#82d4d5");
    block(ctx, 8, torsoY + 11, 3, 3, "#f3e8b0");
  }
  if (char.id === "xiaoyue") {
    block(ctx, -4, torsoY + 3, 8, 4, "#f7f1dd");
    block(ctx, -2, torsoY + 5, 4, 4, "#272435");
    block(ctx, 7, torsoY + 14, 6, 8, "#f6d95c");
    block(ctx, 9, torsoY + 15, 2, 4, "#ffffff");
  }
  if (char.id === "xiaolei") {
    block(ctx, -5, torsoY + 3, 10, 4, "#f7f0df");
    block(ctx, -2, torsoY + 5, 4, 8, "#f5bb43");
    block(ctx, 7, torsoY + 14, 6, 8, "#ff8d42");
    block(ctx, 9, torsoY + 12, 3, 4, "#ffd15d");
  }
  if (char.id === "xiaoxi") {
    block(ctx, -4, torsoY + 3, 8, 3, "#262738");
    block(ctx, -3, torsoY + 5, 6, 4, "#50d2d1");
    block(ctx, 6, torsoY + 12, 6, 8, "#f8f5ea");
    block(ctx, 7, torsoY + 14, 3, 2, "#29283c");
    block(ctx, 8, torsoY + 17, 3, 2, "#ef75ad");
  }
  if (char.id === "xiaowang") {
    block(ctx, -5, torsoY + 3, 10, 3, "#f8feff");
    block(ctx, -2, torsoY + 5, 4, 9, "#244865");
    block(ctx, -9, torsoY + 20, 18, 3, "#d8f6ff");
    block(ctx, 7, torsoY + 11, 6, 10, "#b9edf8");
    block(ctx, 8, torsoY + 13, 4, 6, "#eefeff");
    block(ctx, 9, torsoY + 14, 2, 3, "#65cbe7");
  }
  if (char.id === "xiaoyi") {
    block(ctx, -5, torsoY + 3, 10, 3, "#eef1f4");
    block(ctx, -2, torsoY + 5, 4, 11, "#20232d");
    block(ctx, -9, torsoY + 20, 18, 2, "#858b98");
    block(ctx, 7, torsoY + 11, 7, 10, "#343943");
    block(ctx, 9, torsoY + 14, 3, 4, "#aeb8c7");
    block(ctx, 6, torsoY + 21, 9, 2, "#252933");
  }
  if (char.id === "xiaodong") {
    block(ctx, -5, torsoY + 3, 10, 4, "#d8d3cd");
    block(ctx, -2, torsoY + 6, 5, 12, "#8e2432");
    block(ctx, 1, torsoY + 7, 3, 9, "#25262f");
    block(ctx, -10, torsoY + 8, 4, 14, "#30323c");
    block(ctx, 7, torsoY + 9, 4, 13, "#0f1117");
    block(ctx, 5, torsoY + 18, 7, 2, "#b9bec7");
    block(ctx, 6, torsoY + 20, 5, 2, "#b9bec7");
    block(ctx, -8, torsoY + 21, 16, 2, "#090a0f");
  }
  ctx.restore();
}

function drawHead(ctx, char, state, facing, time) {
  const hurt = state === "hurt" || state === "stunned" || state === "frozen";
  const headY = -67 + (state === "guard" ? 4 : 0) + (hurt ? 2 : 0);
  const bob = state === "idle" ? Math.round(Math.sin(time * 4) * 1) : 0;
  const hairColor = char.hair;
  block(ctx, -5, headY - 5, 10, 9, hairColor);
  block(ctx, -9, headY + 1, 5, 11, hairColor);
  block(ctx, 5, headY + 1, 4, 11, hairColor);
  outlineRect(ctx, -8, headY + bob, 16, 18, char.skin, "#171b33", 2);
  block(ctx, -6, headY + 5 + bob, 3, 3, "#20223b");
  block(ctx, 3, headY + 5 + bob, 3, 3, "#20223b");
  if (!hurt) {
    block(ctx, -5, headY + 5 + bob, 1, 1, "#fff");
    block(ctx, 4, headY + 5 + bob, 1, 1, "#fff");
  } else {
    block(ctx, -7, headY + 6 + bob, 4, 2, "#20223b");
    block(ctx, 3, headY + 6 + bob, 4, 2, "#20223b");
  }
  block(ctx, -1 + (hurt ? -1 : 0), headY + 13 + bob, 3, 1, "#9f5653");
  block(ctx, -8, headY + 2, 4, 4, hairColor);
  block(ctx, 5, headY + 2, 4, 4, hairColor);
  if (char.id === "xiaopan") {
    block(ctx, -7, headY + 3, 14, 2, hairColor);
    block(ctx, -4, headY + 5, 9, 1, hairColor);
  }
  if (char.id === "lincheng") {
    block(ctx, -12, headY + 2, 3, 3, char.accent);
    block(ctx, 9, headY + 1, 3, 3, char.accent);
  }
  if (char.id === "zhouye") {
    block(ctx, -9, headY + 1, 8, 2, "#f2eee7");
    block(ctx, 2, headY + 1, 8, 2, "#f2eee7");
  }
  if (char.id === "xuzhi") {
    block(ctx, -12, headY + 4, 5, 8, "#bd9ce7");
    block(ctx, 8, headY + 4, 4, 8, "#bd9ce7");
    block(ctx, -13, headY + 11, 3, 2, char.accent);
    block(ctx, -9, headY + 11, 3, 2, char.accent);
  }
  if (char.id === "xiaopan") {
    block(ctx, 7, headY + 3, 5, 3, "#58b8e9");
    block(ctx, 8, headY + 4, 3, 1, "#d8f5ff");
    block(ctx, -6, headY + 11, 2, 1, "rgba(224, 102, 117, 0.6)");
    block(ctx, 4, headY + 11, 2, 1, "rgba(224, 102, 117, 0.6)");
  }
  if (char.id === "xiaoli") {
    block(ctx, -11, headY + 3, 4, 24, hairColor);
    block(ctx, 7, headY + 3, 4, 24, hairColor);
    block(ctx, -7, headY + 3, 14, 2, hairColor);
    block(ctx, -3, headY + 5, 9, 1, hairColor);
    block(ctx, -10, headY + 20, 6, 2, "#9a6bcf");
  }
  if (char.id === "xiaoming") {
    block(ctx, -9, headY, 4, 4, hairColor);
    block(ctx, -4, headY - 2, 5, 4, hairColor);
    block(ctx, 2, headY - 1, 5, 4, hairColor);
    block(ctx, 7, headY + 1, 4, 4, hairColor);
    block(ctx, -10, headY + 17, 4, 6, hairColor);
    block(ctx, 7, headY + 17, 4, 6, hairColor);
  }
  if (char.id === "xiaoshao") {
    block(ctx, -12, headY + 3, 5, 25, hairColor);
    block(ctx, 8, headY + 3, 5, 25, hairColor);
    block(ctx, -6, headY + 3, 12, 2, hairColor);
    block(ctx, -10, headY + 17, 4, 8, "#ce709d");
    block(ctx, 7, headY + 17, 4, 8, "#ce709d");
    block(ctx, 2, headY - 3, 5, 3, "#ffe073");
  }
  if (char.id === "xiaoji" || char.id === "xiaowei") {
    block(ctx, -9, headY, 4, 4, hairColor);
    block(ctx, -4, headY - 1, 8, 3, hairColor);
    block(ctx, 6, headY + 1, 4, 4, hairColor);
    block(ctx, -9, headY + 16, 3, 5, hairColor);
    block(ctx, 7, headY + 16, 3, 5, hairColor);
  }
  if (char.id === "xiaowei2") {
    block(ctx, -10, headY, 5, 4, hairColor);
    block(ctx, -3, headY - 2, 7, 4, hairColor);
    block(ctx, 6, headY + 1, 5, 4, hairColor);
    block(ctx, 1, headY + 2, 8, 2, "#332a35");
    block(ctx, -9, headY + 17, 3, 5, hairColor);
    block(ctx, 7, headY + 17, 3, 5, hairColor);
  }
  if (char.id === "xiaomei") {
    block(ctx, -12, headY + 4, 5, 18, hairColor);
    block(ctx, 8, headY + 4, 5, 18, hairColor);
    block(ctx, -7, headY + 2, 15, 3, hairColor);
    block(ctx, -3, headY + 5, 9, 1, hairColor);
    block(ctx, 8, headY + 2, 5, 3, "#f2d66e");
  }
  if (char.id === "xiaoyue") {
    block(ctx, -10, headY, 4, 4, hairColor);
    block(ctx, -4, headY - 3, 5, 5, hairColor);
    block(ctx, 2, headY - 2, 5, 4, hairColor);
    block(ctx, 7, headY + 1, 4, 4, hairColor);
    block(ctx, -10, headY + 17, 3, 5, hairColor);
    block(ctx, 8, headY + 17, 3, 5, hairColor);
    block(ctx, 7, headY + 3, 4, 2, "#ffe36e");
  }
  if (char.id === "xiaolei") {
    block(ctx, -10, headY, 5, 4, hairColor);
    block(ctx, -5, headY - 3, 5, 5, hairColor);
    block(ctx, 1, headY - 4, 5, 6, hairColor);
    block(ctx, 7, headY, 4, 4, hairColor);
    block(ctx, -9, headY + 16, 3, 6, hairColor);
    block(ctx, 7, headY + 16, 3, 6, hairColor);
    block(ctx, -3, headY + 4, 3, 2, "#ff6b4a");
  }
  if (char.id === "xiaoxi") {
    block(ctx, -10, headY + 1, 4, 20, hairColor);
    block(ctx, 7, headY + 1, 4, 20, hairColor);
    block(ctx, -8, headY + 2, 16, 2, hairColor);
    block(ctx, -4, headY + 4, 9, 1, "#f8f7f2");
    block(ctx, 6, headY + 3, 5, 2, "#50d2d1");
  }
  if (char.id === "xiaowang") {
    block(ctx, -11, headY + 3, 4, 19, hairColor);
    block(ctx, 8, headY + 3, 4, 19, hairColor);
    block(ctx, -7, headY + 1, 14, 3, hairColor);
    block(ctx, -4, headY + 4, 8, 1, hairColor);
    block(ctx, 7, headY + 1, 5, 3, "#dffcff");
    block(ctx, 9, headY - 2, 2, 7, "#8ee8fa");
    block(ctx, 7, headY, 6, 2, "#8ee8fa");
    block(ctx, -10, headY + 17, 4, 5, hairColor);
  }
  if (char.id === "xiaoyi") {
    block(ctx, -11, headY + 4, 4, 18, hairColor);
    block(ctx, 8, headY + 4, 4, 18, hairColor);
    block(ctx, -7, headY + 1, 14, 3, hairColor);
    block(ctx, -4, headY + 4, 9, 1, hairColor);
    block(ctx, -10, headY - 2, 20, 3, "#4c5361");
    block(ctx, -12, headY + 6, 4, 8, "#363b46");
    block(ctx, 9, headY + 6, 4, 8, "#363b46");
    block(ctx, -14, headY + 18, 2, 16, "#566070");
    block(ctx, -12, headY + 32, 7, 2, "#8d96a6");
  }
  if (char.id === "xiaodong") {
    block(ctx, -10, headY - 1, 5, 5, hairColor);
    block(ctx, -5, headY - 3, 5, 4, hairColor);
    block(ctx, 0, headY - 4, 5, 5, hairColor);
    block(ctx, 5, headY - 2, 5, 4, hairColor);
    block(ctx, 9, headY + 2, 4, 5, hairColor);
    block(ctx, -11, headY + 6, 3, 11, hairColor);
    block(ctx, 9, headY + 7, 3, 9, hairColor);
    block(ctx, -5, headY + 14, 3, 1, "#8c5551");
    block(ctx, 3, headY + 14, 3, 1, "#8c5551");
    block(ctx, 10, headY + 12, 2, 4, "#dec4a6");
  }
}

function drawArms(ctx, char, state, facing, time, stateTimer = 0) {
  const sleeve = char.jacket;
  const fist = char.skin;
  const normalY = -43;
  const lightStrike = actionPose(stateTimer, 0.045, 0.17, 0.29);
  const heavyStrike = actionPose(stateTimer, 0.12, 0.33, 0.55);
  ctx.save();
  if (state === "light") {
    const extension = Math.round(lightStrike * 12);
    block(ctx, 8 * facing, normalY, (14 + extension) * facing, 5, sleeve);
    block(ctx, (20 + extension) * facing, normalY - 1, 7 * facing, 7, fist);
    block(ctx, (26 + extension) * facing, normalY, 4 * facing, 4, char.accent);
    block(ctx, -12 * facing, normalY + 9, 5 * facing, 10, sleeve);
  } else if (state === "heavy") {
    const extension = Math.round(heavyStrike * 15);
    ctx.translate((2 + heavyStrike * 4) * facing, -3 + heavyStrike * 2);
    block(ctx, 7 * facing, normalY - 2, (24 + extension) * facing, 8, sleeve);
    block(ctx, (27 + extension) * facing, normalY - 4, 9 * facing, 11, fist);
    block(ctx, -13 * facing, normalY + 7, 7 * facing, 13, sleeve);
  } else if (state === "guard") {
    block(ctx, 2, -50, 19, 6, sleeve);
    block(ctx, 10, -54, 10, 17, char.skin);
    block(ctx, -13, -39, 6, 10, sleeve);
    block(ctx, -15, -34, 7, 7, fist);
  } else if (state === "jump") {
    block(ctx, 7 * facing, -53, 11 * facing, 5, sleeve);
    block(ctx, -18 * facing, -39, 5 * facing, 10, sleeve);
    block(ctx, 16 * facing, -55, 5 * facing, 5, fist);
  } else if (state === "special") {
    const raise = Math.round(Math.sin(time * 18) * 2);
    if (char.id === "xiaomei") {
      block(ctx, 7, -47, 15, 5, sleeve);
      block(ctx, 20, -49, 7, 8, fist);
      block(ctx, -12, -47, 5, 14, sleeve);
      block(ctx, -15, -36, 7, 6, fist);
    } else if (char.id === "xiaowang") {
      block(ctx, 6, -51, 14, 5, sleeve);
      block(ctx, 17, -54, 7, 11, fist);
      block(ctx, 22, -51, 5, 5, "#dffcff");
      block(ctx, -12, -51, 6, 14, sleeve);
      block(ctx, -15, -42, 6, 6, fist);
    } else if (char.id === "xiaoyi") {
      block(ctx, 6, -46, 17, 5, sleeve);
      block(ctx, 20, -49, 7, 9, fist);
      block(ctx, -13, -48, 6, 14, sleeve);
      block(ctx, -16, -38, 6, 7, fist);
    } else {
      block(ctx, 7 * facing, -56 + raise, 5, 17, sleeve);
      block(ctx, 7 * facing, -60 + raise, 8, 7, fist);
      block(ctx, -12, -47, 5, 14, sleeve);
    }
  } else if (state === "dash") {
    block(ctx, 7 * facing, -37, 15 * facing, 5, sleeve);
    block(ctx, 19 * facing, -40, 7 * facing, 7, fist);
    block(ctx, -16 * facing, -44, 7 * facing, 5, sleeve);
  } else if (state === "hurt" || state === "stunned" || state === "frozen") {
    block(ctx, 8 * facing, -47, 11 * facing, 5, sleeve);
    block(ctx, -17 * facing, -48, 8 * facing, 5, sleeve);
  } else {
    block(ctx, 8 * facing, normalY, 5, 16, sleeve);
    block(ctx, 7 * facing, normalY + 15, 6, 5, fist);
    block(ctx, -12 * facing, normalY + 2, 5, 15, sleeve);
    block(ctx, -12 * facing, normalY + 16, 6, 5, fist);
  }
  ctx.restore();
}

function drawAttackTrail(ctx, char, state, stateTimer) {
  if (!["light", "heavy", "special"].includes(state)) return;
  const color = char.accent || "#ffe18a";
  ctx.save();
  if (state === "light") {
    const progress = pixelClamp((stateTimer - 0.045) / 0.13, 0, 1);
    if (progress > 0) {
      ctx.globalAlpha = Math.sin(progress * Math.PI) * 0.68;
      block(ctx, 16 + progress * 8, -50, 22, 3, color);
      block(ctx, 24 + progress * 8, -54, 14, 2, "#fff8d8");
    }
  } else if (state === "heavy") {
    const progress = pixelClamp((stateTimer - 0.1) / 0.24, 0, 1);
    if (progress > 0) {
      ctx.globalAlpha = Math.sin(progress * Math.PI) * 0.74;
      block(ctx, 16 + progress * 11, -52, 34, 5, color);
      block(ctx, 25 + progress * 11, -57, 23, 3, "#fff1c1");
      block(ctx, 21 + progress * 11, -44, 18, 2, color);
    }
  } else {
    ctx.globalAlpha = pixelClamp(0.38 + Math.sin(stateTimer * 24) * 0.12, 0.18, 0.58);
    block(ctx, -18, -68, 3, 35, color);
    block(ctx, 16, -61, 3, 28, color);
    block(ctx, -11, -77, 22, 2, "#fff4c7");
  }
  ctx.restore();
}

function drawXiaomeiBottle(ctx, time) {
  block(ctx, 20, -60, 5, 10, "#edd879");
  block(ctx, 19, -54, 7, 4, "#c8a83d");
  block(ctx, 19, -50, 10, 17, "#4fa981");
  block(ctx, 20, -48, 8, 10, "#63c2a1");
  block(ctx, 20, -45, 8, 4, "#f6e7a2");
  block(ctx, 21, -44, 6, 1, "#6b4b39");
  block(ctx, 23, -61, 3, 2, "#f5f0d9");
  const streamY = -45 + Math.sin(time * 18);
  block(ctx, 28, streamY, 8, 4, "#baf3f3");
  block(ctx, 34, streamY - 3, 9, 3, "#8ce8ed");
  block(ctx, 41, streamY + 2, 8, 3, "#c9f9f9");
  block(ctx, 47, streamY - 1, 5, 2, "#7cd9e3");
  for (let i = 0; i < 5; i += 1) {
    const px = 32 + i * 6;
    const py = streamY + Math.sin(time * 12 + i) * 5;
    block(ctx, px, py, 2, 2, i % 2 ? "#efffff" : "#83dfe7");
  }
}

function drawXiaowangFocus(ctx, time) {
  const pulse = Math.sin(time * 15) * 2;
  block(ctx, 26, -58 + pulse, 7, 7, "#eaffff");
  block(ctx, 27, -56 + pulse, 5, 5, "#78d9ee");
  block(ctx, 29, -57 + pulse, 2, 2, "#ffffff");
  block(ctx, 33, -53 - pulse, 3, 3, "#9cecff");
  block(ctx, 23, -51 - pulse, 3, 3, "#9cecff");
}

function drawXiaoyiSpeaker(ctx, time) {
  const pulse = Math.sin(time * 16) * 2;
  block(ctx, 24, -42, 15, 21, "#272b35");
  block(ctx, 26, -40, 11, 17, "#565e6d");
  block(ctx, 28, -37, 7, 7, "#aab4c3");
  block(ctx, 30, -35, 3, 3, "#eef2f8");
  block(ctx, 27, -28, 9, 3, "#363b46");
  ctx.globalAlpha = 0.5;
  block(ctx, 40, -39 + pulse, 5, 2, "#d7deea");
  block(ctx, 45, -42 - pulse, 8, 2, "#aeb8c7");
  block(ctx, 49, -36 + pulse, 7, 2, "#8d96a6");
  ctx.globalAlpha = 1;
}

export function drawStudent(ctx, x, y, char, options = {}) {
  const {
    facing = 1,
    state = "idle",
    scale = 1,
    time = 0,
    stateTimer = 0,
    vx = 0,
    vy = 0,
    landingTimer = 0,
    flash = false,
    alpha = 1
  } = options;
  const speedFactor = pixelClamp(Math.abs(vx) / 135, 0.42, 1.25);
  const walkFrame = time * 9.2 * speedFactor;
  const breathe = state === "idle" ? Math.sin(time * 3.4) : 0;
  const walkBob = state === "walk" ? -Math.abs(Math.sin(walkFrame * 2)) * 1.5 : 0;
  const landing = pixelClamp(landingTimer / 0.14, 0, 1);
  const jumpTilt = state === "jump" ? pixelClamp(vy / 1450, -0.075, 0.095) : 0;
  const hurtTilt = state === "hurt" ? -0.075 : 0;

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  const widthScale = ["xiaoji", "xiaowei", "xiaoyue", "xiaolei"].includes(char.id) ? 1.15 : 1;
  ctx.scale((facing < 0 ? -scale : scale) * widthScale, scale);
  ctx.globalAlpha = alpha;
  drawGroundShadow(ctx, 0, 1, 34 * scale, 0.32);
  ctx.save();
  ctx.translate(0, walkBob + breathe * 0.35);
  ctx.scale(1 + landing * 0.08, 1 - landing * 0.1);
  ctx.rotate(jumpTilt + hurtTilt);
  if (state === "ko") {
    ctx.rotate(-Math.PI / 2);
    ctx.translate(-2, -10);
  } else if (state === "stunned") {
    ctx.rotate(Math.sin(time * 9) * 0.06);
  }
  if (state === "guard") {
    const shieldMain = char.id === "xiaoshao"
      ? "#ffc4dc"
      : char.id === "xiaoxi"
        ? "#fdfdf4"
      : char.id === "xiaomei"
        ? "#baf2ef"
      : char.id === "xiaowang"
        ? "#c9f8ff"
      : char.id === "xiaoyi"
        ? "#c4ccd8"
      : char.id === "xiaodong"
        ? "#52151f"
      : char.id === "xiaoji" || char.id === "xiaowei"
        ? "#e3c174"
        : "#a9e5ff";
    const shieldInk = char.id === "xiaoshao"
      ? "#e15b92"
      : char.id === "xiaoxi"
        ? "#50d2d1"
      : char.id === "xiaomei"
        ? "#58b7bc"
      : char.id === "xiaowang"
        ? "#3e93b1"
      : char.id === "xiaoyi"
        ? "#5e6674"
      : char.id === "xiaodong"
        ? "#e0747c"
      : char.id === "xiaoji" || char.id === "xiaowei"
        ? "#765433"
        : "#4cb8e7";
    block(ctx, -18, -45, 36, 4, shieldMain);
    block(ctx, -15, -41, 30, 2, shieldInk);
    if (char.id === "xiaoshao") {
      block(ctx, -14, -56, 5, 5, shieldMain);
      block(ctx, -9, -56, 5, 5, shieldMain);
      block(ctx, -12, -51, 7, 7, shieldInk);
      block(ctx, 7, -55, 4, 4, shieldMain);
      block(ctx, 11, -55, 4, 4, shieldMain);
      block(ctx, 9, -51, 5, 5, shieldInk);
    }
    if (char.id === "xiaoji" || char.id === "xiaowei") {
      block(ctx, -16, -54, 32, 13, shieldMain);
      block(ctx, -13, -57, 26, 3, shieldInk);
      block(ctx, -9, -50, 18, 6, "#8b6945");
    }
    if (char.id === "xiaomei") {
      for (let i = 0; i < 3; i += 1) {
        block(ctx, -13 + i * 12, -55 + (i % 2) * 3, 7, 7, shieldMain);
      }
    }
    if (char.id === "xiaowang") {
      block(ctx, -14, -56, 7, 7, shieldMain);
      block(ctx, 7, -56, 7, 7, shieldMain);
      block(ctx, -3, -61, 6, 6, shieldInk);
      block(ctx, -9, -39, 18, 4, shieldMain);
    }
    if (char.id === "xiaoyi") {
      block(ctx, -17, -56, 34, 4, "#555d6b");
      block(ctx, -13, -52, 26, 2, shieldInk);
      block(ctx, -19, -49, 5, 12, "#3d434e");
      block(ctx, 14, -49, 5, 12, "#3d434e");
    }
    if (char.id === "xiaodong") {
      block(ctx, -16, -49, 32, 5, shieldMain);
      block(ctx, -13, -45, 26, 3, shieldInk);
      block(ctx, -14, -39, 28, 3, "#171921");
    }
    if (char.id === "xiaoxi") {
      block(ctx, -16, -54, 10, 8, "#ef75ad");
      block(ctx, 6, -54, 10, 8, "#50d2d1");
    }
  }
  drawAttackTrail(ctx, char, state, stateTimer);
  drawLegs(ctx, char, state, walkFrame, facing);
  drawTorso(ctx, char, state, facing, stateTimer, vy);
  drawArms(ctx, char, state, facing, time, stateTimer);
  if (char.id === "xiaomei" && state === "special") {
    drawXiaomeiBottle(ctx, time);
  }
  if (char.id === "xiaowang" && state === "special") {
    drawXiaowangFocus(ctx, time);
  }
  if (char.id === "xiaoyi" && state === "special") {
    drawXiaoyiSpeaker(ctx, time);
  }
  drawHead(ctx, char, state, facing, time + breathe * 0.1);
  if (flash) {
    ctx.globalCompositeOperation = "source-atop";
    ctx.globalAlpha = 0.65;
    block(ctx, -20, -74, 40, 75, "#fff");
  }
  ctx.restore();
  ctx.restore();

  if (state === "stunned") {
    ctx.save();
    ctx.translate(x, y - 77 * scale);
    ctx.fillStyle = "#ffe56a";
    const phase = time * 6;
    for (let i = 0; i < 3; i += 1) {
      const angle = phase + (Math.PI * 2 * i) / 3;
      const px = Math.cos(angle) * 13;
      const py = Math.sin(angle) * 4;
      ctx.fillRect(Math.round(px), Math.round(py), 3, 3);
      ctx.fillRect(Math.round(px + 1), Math.round(py - 2), 1, 1);
    }
    ctx.restore();
  }
}

function drawTeacher(ctx, x, y, boss, options = {}) {
  const { state = "idle", facing = -1, scale = 1.12, time = 0, flash = false, alpha = 1, phase = 1 } = options;
  const walk = state === "walk" ? Math.sin(time * 8) * 2 : 0;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(facing < 0 ? -scale : scale, scale);
  ctx.globalAlpha = alpha;
  drawGroundShadow(ctx, 0, 1, 39, 0.34);
  const attackLean = state === "special" ? 5 : state === "heavy" ? 4 : 0;
  ctx.translate(attackLean, 0);
  drawLegs(ctx, {
    id: "teacher",
    jacket: boss.jacket,
    accent: boss.accent
  }, state, 0, facing);
  block(ctx, -9 - walk, -17, 7, 18, "#34384e");
  block(ctx, 2 + walk, -17, 7, 18, "#34384e");
  drawShoe(ctx, -10, -2, "#242436", facing);
  drawShoe(ctx, 3, -2, "#242436", facing);
  outlineRect(ctx, -12, -50, 24, 32, boss.jacket, "#171b33", 2);
  block(ctx, -3, -48, 6, 16, "#eee5d7");
  block(ctx, -2, -48, 4, 5, boss.accent);
  block(ctx, -11, -21, 22, 3, "#25283c");
  block(ctx, -13, -64, 7, 8, boss.hair);
  block(ctx, 6, -64, 7, 8, boss.hair);
  outlineRect(ctx, -10, -72, 20, 20, boss.skin, "#171b33", 2);
  block(ctx, -14, -72, 9, 4, boss.hair);
  block(ctx, 5, -72, 9, 4, boss.hair);
  block(ctx, -6, -65, 3, 2, "#202039");
  block(ctx, 4, -65, 3, 2, "#202039");
  block(ctx, -5, -57, 10, 1, "#814b4c");
  if (boss.id === "exam") {
    block(ctx, -11, -69, 22, 3, "#f7ead5");
    block(ctx, -1, -76, 3, 7, "#d34d5d");
  }
  if (state === "light" || state === "heavy") {
    block(ctx, 8 * facing, -47, 22 * facing, 6, boss.jacket);
    block(ctx, 26 * facing, -50, 9 * facing, 10, boss.skin);
    block(ctx, 32 * facing, -62, 4 * facing, 25, "#2d2b3c");
    block(ctx, 29 * facing, -37, 12 * facing, 4, "#e5c46e");
  } else if (state === "special") {
    block(ctx, 4, -63, 5, 20, boss.jacket);
    block(ctx, 2, -67, 9, 7, boss.skin);
    block(ctx, 7, -76, 4, 17, "#efe1b8");
    block(ctx, 4, -79, 10, 4, "#e34f5e");
  } else {
    block(ctx, 8, -47, 5, 17, boss.jacket);
    block(ctx, 7, -31, 7, 5, boss.skin);
    block(ctx, -13, -46, 5, 17, boss.jacket);
    block(ctx, -14, -29, 7, 5, boss.skin);
  }
  if (phase >= 2) {
    ctx.globalAlpha = 0.28;
    block(ctx, -20, -83, 40, 4, boss.accent);
    block(ctx, -17, -87, 34, 3, boss.accent);
  }
  if (flash) {
    ctx.globalCompositeOperation = "source-atop";
    ctx.globalAlpha = 0.65;
    block(ctx, -25, -82, 50, 84, "#fff");
  }
  ctx.restore();
}

function drawSpeakerBoss(ctx, x, y, boss, options = {}) {
  const { state = "idle", scale = 1.08, time = 0, flash = false, alpha = 1, phase = 1 } = options;
  const pulse = 1 + Math.sin(time * 8) * 0.025;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale * pulse, scale * pulse);
  ctx.globalAlpha = alpha;
  drawGroundShadow(ctx, 0, 1, 43, 0.38);
  block(ctx, -4, -30, 8, 30, "#2d2c3c");
  block(ctx, -14, -5, 28, 5, "#202231");
  outlineRect(ctx, -21, -78, 42, 51, boss.color, "#171b33", 3);
  block(ctx, -17, -74, 34, 17, "#d7b87f");
  block(ctx, -13, -71, 26, 10, "#4c3d49");
  block(ctx, -14, -55, 28, 23, "#3b394c");
  block(ctx, -9, -51, 18, 15, "#222435");
  block(ctx, -5, -47, 10, 7, "#f3d068");
  block(ctx, -13, -82, 26, 5, "#33283e");
  block(ctx, -2, -88, 4, 6, "#33283e");
  if (state === "special") {
    ctx.globalAlpha = alpha * 0.54;
    for (let i = 1; i <= 3; i += 1) {
      block(ctx, 25 + i * 8, -67 - i * 4, 3, 22 + i * 8, "#f8da7d");
      block(ctx, -29 - i * 8, -67 - i * 4, 3, 22 + i * 8, "#f8da7d");
    }
  }
  if (phase >= 2) {
    ctx.globalAlpha = alpha * (0.5 + Math.sin(time * 6) * 0.2);
    block(ctx, -28, -83, 56, 3, boss.accent);
    block(ctx, -24, -88, 48, 3, boss.accent);
  }
  if (flash) {
    ctx.globalCompositeOperation = "source-atop";
    ctx.globalAlpha = 0.6;
    block(ctx, -28, -91, 56, 91, "#fff");
  }
  ctx.restore();
}

export function drawBoss(ctx, x, y, boss, options = {}) {
  if (boss.bossShape === "speaker") {
    drawSpeakerBoss(ctx, x, y, boss, options);
  } else {
    drawTeacher(ctx, x, y, boss, options);
  }
}

export function drawPortrait(ctx, width, height, character, options = {}) {
  const { time = 0, background = true } = options;
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;
  if (background) {
    if (character.cardStyle === "rainbow") {
      const rainbow = ctx.createLinearGradient(0, 0, width, height);
      rainbow.addColorStop(0, "#ff89ae");
      rainbow.addColorStop(0.22, "#ffd56d");
      rainbow.addColorStop(0.44, "#7ce1ae");
      rainbow.addColorStop(0.68, "#70c5f4");
      rainbow.addColorStop(0.84, "#a68cf0");
      rainbow.addColorStop(1, "#f29ac5");
      ctx.fillStyle = rainbow;
      ctx.fillRect(0, 0, width, height);
    } else if (character.cardStyle === "black") {
      const noir = ctx.createLinearGradient(0, 0, width, height);
      noir.addColorStop(0, "#292732");
      noir.addColorStop(0.62, "#111116");
      noir.addColorStop(1, "#351926");
      ctx.fillStyle = noir;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = "#d94e79";
      ctx.fillRect(width * 0.63, 0, width * 0.37, height);
      ctx.globalAlpha = 1;
      drawPixelRose(ctx, width * 0.12, height * 0.25, Math.max(0.8, width / 150), "#c23d63");
      drawPixelRose(ctx, width * 0.85, height * 0.38, Math.max(0.7, width / 175), "#df6388");
      drawPixelRose(ctx, width * 0.18, height * 0.72, Math.max(0.65, width / 190), "#a92f54");
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = "#d84f76";
      for (let i = 0; i < 5; i += 1) {
        ctx.fillRect(width * 0.72 + i * 7, height * 0.16 + (i % 2) * 8, 7, 4);
      }
      ctx.globalAlpha = 1;
    } else {
      if (character.cardStyle === "doodle") {
        ctx.fillStyle = "#f9f5e8";
        ctx.fillRect(0, 0, width, height);
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = "#4fd4d2";
        ctx.fillRect(width * 0.12, height * 0.18, 18, 5);
        ctx.fillRect(width * 0.78, height * 0.64, 23, 4);
        ctx.fillStyle = "#ef75ad";
        ctx.fillRect(width * 0.72, height * 0.24, 7, 20);
        ctx.fillRect(width * 0.19, height * 0.71, 5, 15);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = character.color;
        ctx.fillRect(0, 0, width, height);
      }
    }
    ctx.globalAlpha = 0.15;
    for (let y = 10; y < height; y += 23) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, y, width, 2);
    }
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = "#10152b";
    ctx.fillRect(0, height * 0.75, width, height * 0.25);
    ctx.globalAlpha = 1;
  }
  const scale = Math.min(width / 74, height / 82);
  drawStudent(ctx, width / 2, height * 0.93, character, {
    scale,
    state: "idle",
    facing: 1,
    time
  });
}

export function drawTinyStage(ctx, width, height, stage, time = 0) {
  ctx.clearRect(0, 0, width, height);
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, stage.sky);
  sky.addColorStop(1, stage.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(255, 243, 191, 0.72)";
  ctx.fillRect(Math.round(width * 0.7), 13, 14, 14);
  ctx.fillStyle = stage.floor;
  ctx.fillRect(0, height * 0.72, width, height * 0.28);
  ctx.fillStyle = stage.accent;
  ctx.fillRect(0, height * 0.72, width, 2);
  for (let x = 0; x < width; x += 22) {
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(x, height * 0.74, 1, height * 0.26);
  }
}

export function drawBackdrop(ctx, width, height, stage, time = 0) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, stage.sky);
  gradient.addColorStop(0.72, stage.skyBottom);
  gradient.addColorStop(1, stage.floor);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  if (stage === undefined) return;

  const horizon = 248;
  const floorY = 296;
  const accent = stage.accent;
  const pixel = (x, y, w, h, color) => block(ctx, x, y, w, h, color);

  if (stage.name.includes("走廊")) {
    pixel(0, 0, width, 36, "#384d6b");
    for (let x = 20; x < width; x += 78) {
      pixel(x, 8, 52, 20, "#b8cfce");
      pixel(x + 3, 11, 46, 14, "#9dc4d0");
      pixel(x + 22, 11, 3, 14, "#6c96a7");
    }
    pixel(0, 36, width, 212, "#d4c9ae");
    for (let x = 0; x < width; x += 48) {
      pixel(x, 36, 2, 212, "rgba(93, 81, 71, 0.15)");
    }
    for (let y = 63; y < 240; y += 49) {
      pixel(0, y, width, 2, "rgba(122, 98, 77, 0.12)");
    }
    for (let i = 0; i < 4; i += 1) {
      const left = 32 + i * 156;
      pixel(left, 83, 92, 143, "#6f98a6");
      pixel(left + 7, 90, 78, 116, "#8bc8d8");
      pixel(left + 44, 90, 4, 116, "#547b89");
      pixel(left - 5, 78, 102, 7, "#334054");
      pixel(left + 8, 98, 22, 31, "rgba(255,255,255,0.26)");
      pixel(left + 9, 129, 18, 54, "rgba(255,255,255,0.1)");
    }
    pixel(0, 235, width, 61, "#907155");
    pixel(0, 248, width, 4, "#675044");
    pixel(0, 248, width, 48, "#8e7159");
    for (let x = -20; x < width + 30; x += 45) {
      pixel(x, 256, 44, 2, "#725742");
      pixel(x + 22, 248, 2, 48, "#725742");
    }
    for (let i = 0; i < 5; i += 1) {
      const bulbOn = Math.sin(time * 2 + i) > -0.8;
      pixel(40 + i * 135, 36, 54, 4, "#424453");
      pixel(60 + i * 135, 40, 13, 3, bulbOn ? "#fff0aa" : "#686b72");
      if (bulbOn) {
        ctx.save();
        ctx.globalAlpha = 0.08;
        ctx.fillStyle = "#fff2ac";
        ctx.beginPath();
        ctx.moveTo(54 + i * 135, 43);
        ctx.lineTo(93 + i * 135, 43);
        ctx.lineTo(126 + i * 135, 246);
        ctx.lineTo(18 + i * 135, 246);
        ctx.fill();
        ctx.restore();
      }
    }
    return;
  }

  if (stage.name.includes("天台")) {
    pixel(0, 0, width, 238, "rgba(255,255,255,0)");
    ctx.save();
    ctx.globalAlpha = 0.22 + Math.sin(time * 1.2) * 0.03;
    pixel(0, 104, width, 4, "#ffe0ae");
    pixel(0, 126, width, 3, "#ffe0ae");
    pixel(0, 151, width, 2, "#ffe0ae");
    ctx.restore();
    pixel(width - 92, 39, 38, 38, "#ffdf7e");
    pixel(width - 100, 47, 54, 22, "#ffdf7e");
    pixel(0, 189, width, 67, "#8d6871");
    for (let x = 14; x < width; x += 54) {
      pixel(x, 189, 6, 108, "#3e3b51");
      pixel(x + 5, 171, 2, 20, "#3e3b51");
    }
    pixel(0, 187, width, 5, "#3e3b51");
    pixel(78, 178, 88, 58, "#5d4a5d");
    pixel(88, 185, 68, 42, "#e9c889");
    pixel(103, 194, 38, 20, "#514457");
    pixel(35, 244, 90, 52, "#bc8d68");
    pixel(50, 257, 60, 4, "#8f6957");
    pixel(0, 283, width, 77, "#6f5b5b");
    for (let x = -20; x < width + 30; x += 62) {
      pixel(x, 294, 60, 2, "#594b50");
    }
    return;
  }

  if (stage.name.includes("教室")) {
    pixel(0, 0, width, 242, stage.wall);
    pixel(0, 0, width, 41, "#3d3851");
    pixel(0, 38, width, 4, "#292b40");
    for (let x = 25; x < width; x += 95) {
      pixel(x, 9, 65, 20, "#f0dba0");
      pixel(x + 7, 15, 51, 3, "#51485b");
      pixel(x + 15, 21, 36, 2, "#51485b");
    }
    pixel(574, 53, 31, 31, "#3c3848");
    pixel(578, 57, 23, 23, "#e9dba9");
    pixel(588, 60, 2, 9, "#68545a");
    pixel(590, 68, 8, 2, "#68545a");
    pixel(588, 68, 2, 2, "#b35662");
    pixel(42, 68, 248, 104, "#506244");
    pixel(47, 73, 238, 94, "#314d37");
    pixel(50, 76, 232, 88, "#42643e");
    pixel(57, 82, 44, 8, "#d5e4b8");
    pixel(57, 100, 90, 5, "#b6ce92");
    pixel(57, 112, 73, 4, "#b6ce92");
    pixel(57, 128, 108, 4, "#d0dfad");
    pixel(209, 91, 62, 52, "#ddc794");
    pixel(219, 102, 42, 4, "#725b51");
    pixel(219, 112, 28, 3, "#725b51");
    pixel(336, 74, 78, 79, "#506387");
    pixel(344, 82, 62, 63, "#9dc4d8");
    pixel(373, 82, 3, 63, "#627c93");
    pixel(347, 86, 14, 3, "#d7edf0");
    pixel(348, 89, 7, 24, "rgba(235, 250, 251, 0.3)");
    pixel(417, 72, 7, 85, "#3a4058");
    pixel(428, 72, 7, 85, "#3a4058");
    pixel(452, 72, 7, 85, "#3a4058");
    pixel(447, 84, 63, 3, "#b9d8e2");
    pixel(451, 130, 59, 3, "#b9d8e2");
    pixel(430, 188, 18, 23, "#5d596b");
    pixel(433, 191, 12, 14, "#e8dcb6");
    pixel(437, 194, 4, 7, "#d56f69");
    for (let row = 0; row < 2; row += 1) {
      for (let i = 0; i < 6; i += 1) {
        const deskX = 20 + i * 105 + row * 16;
        const deskY = 166 + row * 20;
        pixel(deskX, deskY, 61, 6, row === 0 ? "#876b50" : "#987353");
        pixel(deskX + 5, deskY + 6, 4, 28, "#5e4b44");
        pixel(deskX + 51, deskY + 6, 4, 28, "#5e4b44");
        pixel(deskX + 2, deskY + 30, 57, 2, "#725744");
      }
    }
    pixel(0, 221, width, 75, "#5a4f5e");
    pixel(0, 218, width, 3, "#474151");
    for (let i = 0; i < 7; i += 1) {
      const x = 8 + i * 99;
      pixel(x, 222, 74, 8, "#9e754d");
      pixel(x + 4, 225, 66, 2, "#bd9162");
      pixel(x + 6, 230, 5, 40, "#68524a");
      pixel(x + 60, 230, 5, 40, "#68524a");
      pixel(x + 2, 268, 70, 3, "#7d5d49");
    }
    ctx.save();
    ctx.globalAlpha = 0.16;
    const windowLight = ctx.createLinearGradient(336, 74, 248, 292);
    windowLight.addColorStop(0, "#d9f4f6");
    windowLight.addColorStop(1, "rgba(255, 228, 164, 0)");
    ctx.fillStyle = windowLight;
    ctx.beginPath();
    ctx.moveTo(342, 79);
    ctx.lineTo(408, 79);
    ctx.lineTo(339, 292);
    ctx.lineTo(247, 292);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.09;
    pixel(306, 36, 110, 206, "#c9bdf0");
    ctx.restore();
    return;
  }

  pixel(0, 0, width, 243, stage.sky);
  pixel(0, 110, width, 4, "rgba(255,255,255,0.12)");
  pixel(0, 191, width, 65, stage.wall);
  pixel(0, 187, width, 6, "#393e5e");
  for (let x = 8; x < width; x += 63) {
    pixel(x, 193, 8, 105, "#383c5d");
    pixel(x + 6, 181, 2, 16, "#383c5d");
  }
  pixel(0, 255, width, 105, stage.floor);
  pixel(0, 255, width, 4, "#37364b");
  for (let x = -30; x < width + 40; x += 70) {
    pixel(x, 266, 64, 2, "#494658");
  }
  for (let i = 0; i < 8; i += 1) {
    ctx.save();
    ctx.globalAlpha = 0.1 + (i % 3) * 0.03;
    pixel(20 + i * 93, 45 + (i % 2) * 28, 4, 4, "#fff2c5");
    ctx.restore();
  }
}

export function drawStageIcon(ctx, stage, width, height, time = 0) {
  ctx.clearRect(0, 0, width, height);
  const exact = stage.name.includes("走廊") ? "hall" : stage.name.includes("天台") ? "roof" : "exam";
  const pseudoStage = exact === "hall"
    ? { name: "走廊", sky: "#7eb5cc", skyBottom: "#d7b87b", floor: "#947557", wall: "#d8ccb1", accent: "#335d86" }
    : exact === "roof"
      ? { name: "天台", sky: "#ef866d", skyBottom: "#ffd387", floor: "#7b6460", wall: "#c68572", accent: "#463e5d" }
      : { name: "教室", sky: "#5a5382", skyBottom: "#b88491", floor: "#675b68", wall: "#8f7fa1", accent: "#332d4a" };
  drawBackdrop(ctx, width, height, pseudoStage, time);
}
