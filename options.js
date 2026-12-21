function Eh(_) {
  return _ && _.__esModule && Object.prototype.hasOwnProperty.call(_, "default") ? _.default : _;
}
var Ao = { exports: {} }, cn = {};
/**
 * @license React
 * react-jsx-runtime.production.js
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
var uv;
function _h() {
  if (uv) return cn;
  uv = 1;
  var _ = Symbol.for("react.transitional.element"), g = Symbol.for("react.fragment");
  function z(r, D, w) {
    var Q = null;
    if (w !== void 0 && (Q = "" + w), D.key !== void 0 && (Q = "" + D.key), "key" in D) {
      w = {};
      for (var x in D)
        x !== "key" && (w[x] = D[x]);
    } else w = D;
    return D = w.ref, {
      $$typeof: _,
      type: r,
      key: Q,
      ref: D !== void 0 ? D : null,
      props: w
    };
  }
  return cn.Fragment = g, cn.jsx = z, cn.jsxs = z, cn;
}
var ev;
function Ah() {
  return ev || (ev = 1, Ao.exports = _h()), Ao.exports;
}
var O = Ah(), zo = { exports: {} }, Z = {};
/**
 * @license React
 * react.production.js
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
var av;
function zh() {
  if (av) return Z;
  av = 1;
  var _ = Symbol.for("react.transitional.element"), g = Symbol.for("react.portal"), z = Symbol.for("react.fragment"), r = Symbol.for("react.strict_mode"), D = Symbol.for("react.profiler"), w = Symbol.for("react.consumer"), Q = Symbol.for("react.context"), x = Symbol.for("react.forward_ref"), F = Symbol.for("react.suspense"), tl = Symbol.for("react.memo"), p = Symbol.for("react.lazy"), b = Symbol.for("react.activity"), j = Symbol.for("react.view_transition"), El = Symbol.iterator;
  function zl(s) {
    return s === null || typeof s != "object" ? null : (s = El && s[El] || s["@@iterator"], typeof s == "function" ? s : null);
  }
  var Ul = {
    isMounted: function() {
      return !1;
    },
    enqueueForceUpdate: function() {
    },
    enqueueReplaceState: function() {
    },
    enqueueSetState: function() {
    }
  }, B = Object.assign, Yl = {};
  function il(s, A, Y) {
    this.props = s, this.context = A, this.refs = Yl, this.updater = Y || Ul;
  }
  il.prototype.isReactComponent = {}, il.prototype.setState = function(s, A) {
    if (typeof s != "object" && typeof s != "function" && s != null)
      throw Error(
        "takes an object of state variables to update or a function which returns an object of state variables."
      );
    this.updater.enqueueSetState(this, s, A, "setState");
  }, il.prototype.forceUpdate = function(s) {
    this.updater.enqueueForceUpdate(this, s, "forceUpdate");
  };
  function _l() {
  }
  _l.prototype = il.prototype;
  function ft(s, A, Y) {
    this.props = s, this.context = A, this.refs = Yl, this.updater = Y || Ul;
  }
  var Il = ft.prototype = new _l();
  Il.constructor = ft, B(Il, il.prototype), Il.isPureReactComponent = !0;
  var $l = Array.isArray;
  function W() {
  }
  var cl = { H: null, A: null, T: null, S: null }, Gt = Object.prototype.hasOwnProperty;
  function Et(s, A, Y) {
    var q = Y.ref;
    return {
      $$typeof: _,
      type: s,
      key: A,
      ref: q !== void 0 ? q : null,
      props: Y
    };
  }
  function _t(s, A) {
    return Et(s.type, A, s.props);
  }
  function ot(s) {
    return typeof s == "object" && s !== null && s.$$typeof === _;
  }
  function Su(s) {
    var A = { "=": "=0", ":": "=2" };
    return "$" + s.replace(/[=:]/g, function(Y) {
      return A[Y];
    });
  }
  var Fu = /\/+/g;
  function ql(s, A) {
    return typeof s == "object" && s !== null && s.key != null ? Su("" + s.key) : A.toString(36);
  }
  function C(s) {
    switch (s.status) {
      case "fulfilled":
        return s.value;
      case "rejected":
        throw s.reason;
      default:
        switch (typeof s.status == "string" ? s.then(W, W) : (s.status = "pending", s.then(
          function(A) {
            s.status === "pending" && (s.status = "fulfilled", s.value = A);
          },
          function(A) {
            s.status === "pending" && (s.status = "rejected", s.reason = A);
          }
        )), s.status) {
          case "fulfilled":
            return s.value;
          case "rejected":
            throw s.reason;
        }
    }
    throw s;
  }
  function X(s, A, Y, q, el) {
    var al = typeof s;
    (al === "undefined" || al === "boolean") && (s = null);
    var fl = !1;
    if (s === null) fl = !0;
    else
      switch (al) {
        case "bigint":
        case "string":
        case "number":
          fl = !0;
          break;
        case "object":
          switch (s.$$typeof) {
            case _:
            case g:
              fl = !0;
              break;
            case p:
              return fl = s._init, X(
                fl(s._payload),
                A,
                Y,
                q,
                el
              );
          }
      }
    if (fl)
      return el = el(s), fl = q === "" ? "." + ql(s, 0) : q, $l(el) ? (Y = "", fl != null && (Y = fl.replace(Fu, "$&/") + "/"), X(el, A, Y, "", function(uu) {
        return uu;
      })) : el != null && (ot(el) && (el = _t(
        el,
        Y + (el.key == null || s && s.key === el.key ? "" : ("" + el.key).replace(
          Fu,
          "$&/"
        ) + "/") + fl
      )), A.push(el)), 1;
    fl = 0;
    var R = q === "" ? "." : q + ":";
    if ($l(s))
      for (var L = 0; L < s.length; L++)
        q = s[L], al = R + ql(q, L), fl += X(
          q,
          A,
          Y,
          al,
          el
        );
    else if (L = zl(s), typeof L == "function")
      for (s = L.call(s), L = 0; !(q = s.next()).done; )
        q = q.value, al = R + ql(q, L++), fl += X(
          q,
          A,
          Y,
          al,
          el
        );
    else if (al === "object") {
      if (typeof s.then == "function")
        return X(
          C(s),
          A,
          Y,
          q,
          el
        );
      throw A = String(s), Error(
        "Objects are not valid as a React child (found: " + (A === "[object Object]" ? "object with keys {" + Object.keys(s).join(", ") + "}" : A) + "). If you meant to render a collection of children, use an array instead."
      );
    }
    return fl;
  }
  function V(s, A, Y) {
    if (s == null) return s;
    var q = [], el = 0;
    return X(s, q, "", "", function(al) {
      return A.call(Y, al, el++);
    }), q;
  }
  function hl(s) {
    if (s._status === -1) {
      var A = s._result, Y = A();
      Y.then(
        function(q) {
          (s._status === 0 || s._status === -1) && (s._status = 1, s._result = q, Y.status === void 0 && (Y.status = "fulfilled", Y.value = q));
        },
        function(q) {
          (s._status === 0 || s._status === -1) && (s._status = 2, s._result = q, Y.status === void 0 && (Y.status = "rejected", Y.reason = q));
        }
      ), s._status === -1 && (s._status = 0, s._result = Y);
    }
    if (s._status === 1) return s._result.default;
    throw s._result;
  }
  var sl = typeof reportError == "function" ? reportError : function(s) {
    if (typeof window == "object" && typeof window.ErrorEvent == "function") {
      var A = new window.ErrorEvent("error", {
        bubbles: !0,
        cancelable: !0,
        message: typeof s == "object" && s !== null && typeof s.message == "string" ? String(s.message) : String(s),
        error: s
      });
      if (!window.dispatchEvent(A)) return;
    } else if (typeof process == "object" && typeof process.emit == "function") {
      process.emit("uncaughtException", s);
      return;
    }
    console.error(s);
  };
  function Rt(s) {
    var A = cl.T, Y = {};
    Y.types = A !== null ? A.types : null, cl.T = Y;
    try {
      var q = s(), el = cl.S;
      el !== null && el(Y, q), typeof q == "object" && q !== null && typeof q.then == "function" && q.then(W, sl);
    } catch (al) {
      sl(al);
    } finally {
      A !== null && Y.types !== null && (A.types = Y.types), cl.T = A;
    }
  }
  function tu(s) {
    var A = cl.T;
    if (A !== null) {
      var Y = A.types;
      Y === null ? A.types = [s] : Y.indexOf(s) === -1 && Y.push(s);
    } else Rt(tu.bind(null, s));
  }
  var $u = {
    map: V,
    forEach: function(s, A, Y) {
      V(
        s,
        function() {
          A.apply(this, arguments);
        },
        Y
      );
    },
    count: function(s) {
      var A = 0;
      return V(s, function() {
        A++;
      }), A;
    },
    toArray: function(s) {
      return V(s, function(A) {
        return A;
      }) || [];
    },
    only: function(s) {
      if (!ot(s))
        throw Error(
          "React.Children.only expected to receive a single React element child."
        );
      return s;
    }
  };
  return Z.Activity = b, Z.Children = $u, Z.Component = il, Z.Fragment = z, Z.Profiler = D, Z.PureComponent = ft, Z.StrictMode = r, Z.Suspense = F, Z.ViewTransition = j, Z.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = cl, Z.__COMPILER_RUNTIME = {
    __proto__: null,
    c: function(s) {
      return cl.H.useMemoCache(s);
    }
  }, Z.addTransitionType = tu, Z.cache = function(s) {
    return function() {
      return s.apply(null, arguments);
    };
  }, Z.cacheSignal = function() {
    return null;
  }, Z.cloneElement = function(s, A, Y) {
    if (s == null)
      throw Error(
        "The argument must be a React element, but you passed " + s + "."
      );
    var q = B({}, s.props), el = s.key;
    if (A != null)
      for (al in A.key !== void 0 && (el = "" + A.key), A)
        !Gt.call(A, al) || al === "key" || al === "__self" || al === "__source" || al === "ref" && A.ref === void 0 || (q[al] = A[al]);
    var al = arguments.length - 2;
    if (al === 1) q.children = Y;
    else if (1 < al) {
      for (var fl = Array(al), R = 0; R < al; R++)
        fl[R] = arguments[R + 2];
      q.children = fl;
    }
    return Et(s.type, el, q);
  }, Z.createContext = function(s) {
    return s = {
      $$typeof: Q,
      _currentValue: s,
      _currentValue2: s,
      _threadCount: 0,
      Provider: null,
      Consumer: null
    }, s.Provider = s, s.Consumer = {
      $$typeof: w,
      _context: s
    }, s;
  }, Z.createElement = function(s, A, Y) {
    var q, el = {}, al = null;
    if (A != null)
      for (q in A.key !== void 0 && (al = "" + A.key), A)
        Gt.call(A, q) && q !== "key" && q !== "__self" && q !== "__source" && (el[q] = A[q]);
    var fl = arguments.length - 2;
    if (fl === 1) el.children = Y;
    else if (1 < fl) {
      for (var R = Array(fl), L = 0; L < fl; L++)
        R[L] = arguments[L + 2];
      el.children = R;
    }
    if (s && s.defaultProps)
      for (q in fl = s.defaultProps, fl)
        el[q] === void 0 && (el[q] = fl[q]);
    return Et(s, al, el);
  }, Z.createRef = function() {
    return { current: null };
  }, Z.forwardRef = function(s) {
    return { $$typeof: x, render: s };
  }, Z.isValidElement = ot, Z.lazy = function(s) {
    return {
      $$typeof: p,
      _payload: { _status: -1, _result: s },
      _init: hl
    };
  }, Z.memo = function(s, A) {
    return {
      $$typeof: tl,
      type: s,
      compare: A === void 0 ? null : A
    };
  }, Z.startTransition = Rt, Z.unstable_useCacheRefresh = function() {
    return cl.H.useCacheRefresh();
  }, Z.use = function(s) {
    return cl.H.use(s);
  }, Z.useActionState = function(s, A, Y) {
    return cl.H.useActionState(s, A, Y);
  }, Z.useCallback = function(s, A) {
    return cl.H.useCallback(s, A);
  }, Z.useContext = function(s) {
    return cl.H.useContext(s);
  }, Z.useDebugValue = function() {
  }, Z.useDeferredValue = function(s, A) {
    return cl.H.useDeferredValue(s, A);
  }, Z.useEffect = function(s, A) {
    return cl.H.useEffect(s, A);
  }, Z.useEffectEvent = function(s) {
    return cl.H.useEffectEvent(s);
  }, Z.useId = function() {
    return cl.H.useId();
  }, Z.useImperativeHandle = function(s, A, Y) {
    return cl.H.useImperativeHandle(s, A, Y);
  }, Z.useInsertionEffect = function(s, A) {
    return cl.H.useInsertionEffect(s, A);
  }, Z.useLayoutEffect = function(s, A) {
    return cl.H.useLayoutEffect(s, A);
  }, Z.useMemo = function(s, A) {
    return cl.H.useMemo(s, A);
  }, Z.useOptimistic = function(s, A) {
    return cl.H.useOptimistic(s, A);
  }, Z.useReducer = function(s, A, Y) {
    return cl.H.useReducer(s, A, Y);
  }, Z.useRef = function(s) {
    return cl.H.useRef(s);
  }, Z.useState = function(s) {
    return cl.H.useState(s);
  }, Z.useSyncExternalStore = function(s, A, Y) {
    return cl.H.useSyncExternalStore(
      s,
      A,
      Y
    );
  }, Z.useTransition = function() {
    return cl.H.useTransition();
  }, Z.version = "19.3.1", Z;
}
var nv;
function po() {
  return nv || (nv = 1, zo.exports = zh()), zo.exports;
}
var be = po();
const Oh = /* @__PURE__ */ Eh(be);
var Oo = { exports: {} }, fn = {}, No = { exports: {} }, Do = {};
/**
 * @license React
 * scheduler.production.js
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
var iv;
function Nh() {
  return iv || (iv = 1, (function(_) {
    function g(C, X) {
      var V = C.length;
      C.push(X);
      l: for (; 0 < V; ) {
        var hl = V - 1 >>> 1, sl = C[hl];
        if (0 < D(sl, X))
          C[hl] = X, C[V] = sl, V = hl;
        else break l;
      }
    }
    function z(C) {
      return C.length === 0 ? null : C[0];
    }
    function r(C) {
      if (C.length === 0) return null;
      var X = C[0], V = C.pop();
      if (V !== X) {
        C[0] = V;
        l: for (var hl = 0, sl = C.length, Rt = sl >>> 1; hl < Rt; ) {
          var tu = 2 * (hl + 1) - 1, $u = C[tu], s = tu + 1, A = C[s];
          if (0 > D($u, V))
            s < sl && 0 > D(A, $u) ? (C[hl] = A, C[s] = V, hl = s) : (C[hl] = $u, C[tu] = V, hl = tu);
          else if (s < sl && 0 > D(A, V))
            C[hl] = A, C[s] = V, hl = s;
          else break l;
        }
      }
      return X;
    }
    function D(C, X) {
      var V = C.sortIndex - X.sortIndex;
      return V !== 0 ? V : C.id - X.id;
    }
    if (_.unstable_now = void 0, typeof performance == "object" && typeof performance.now == "function") {
      var w = performance;
      _.unstable_now = function() {
        return w.now();
      };
    } else {
      var Q = Date, x = Q.now();
      _.unstable_now = function() {
        return Q.now() - x;
      };
    }
    var F = [], tl = [], p = 1, b = null, j = 3, El = !1, zl = !1, Ul = !1, B = !1, Yl = typeof setTimeout == "function" ? setTimeout : null, il = typeof clearTimeout == "function" ? clearTimeout : null, _l = typeof setImmediate < "u" ? setImmediate : null;
    function ft(C) {
      for (var X = z(tl); X !== null; ) {
        if (X.callback === null) r(tl);
        else if (X.startTime <= C)
          r(tl), X.sortIndex = X.expirationTime, g(F, X);
        else break;
        X = z(tl);
      }
    }
    function Il(C) {
      if (Ul = !1, ft(C), !zl)
        if (z(F) !== null)
          zl = !0, $l || ($l = !0, ot());
        else {
          var X = z(tl);
          X !== null && ql(Il, X.startTime - C);
        }
    }
    var $l = !1, W = -1, cl = 5, Gt = -1;
    function Et() {
      return B ? !0 : !(_.unstable_now() - Gt < cl);
    }
    function _t() {
      if (B = !1, $l) {
        var C = _.unstable_now();
        Gt = C;
        var X = !0;
        try {
          l: {
            zl = !1, Ul && (Ul = !1, il(W), W = -1), El = !0;
            var V = j;
            try {
              t: {
                for (ft(C), b = z(F); b !== null && !(b.expirationTime > C && Et()); ) {
                  var hl = b.callback;
                  if (typeof hl == "function") {
                    b.callback = null, j = b.priorityLevel;
                    var sl = hl(
                      b.expirationTime <= C
                    );
                    if (C = _.unstable_now(), typeof sl == "function") {
                      b.callback = sl, ft(C), X = !0;
                      break t;
                    }
                    b === z(F) && r(F), ft(C);
                  } else r(F);
                  b = z(F);
                }
                if (b !== null) X = !0;
                else {
                  var Rt = z(tl);
                  Rt !== null && ql(
                    Il,
                    Rt.startTime - C
                  ), X = !1;
                }
              }
              break l;
            } finally {
              b = null, j = V, El = !1;
            }
            X = void 0;
          }
        } finally {
          X ? ot() : $l = !1;
        }
      }
    }
    var ot;
    if (typeof _l == "function")
      ot = function() {
        _l(_t);
      };
    else if (typeof MessageChannel < "u") {
      var Su = new MessageChannel(), Fu = Su.port2;
      Su.port1.onmessage = _t, ot = function() {
        Fu.postMessage(null);
      };
    } else
      ot = function() {
        Yl(_t, 0);
      };
    function ql(C, X) {
      W = Yl(function() {
        C(_.unstable_now());
      }, X);
    }
    _.unstable_IdlePriority = 5, _.unstable_ImmediatePriority = 1, _.unstable_LowPriority = 4, _.unstable_NormalPriority = 3, _.unstable_Profiling = null, _.unstable_UserBlockingPriority = 2, _.unstable_cancelCallback = function(C) {
      C.callback = null;
    }, _.unstable_forceFrameRate = function(C) {
      0 > C || 125 < C ? console.error(
        "forceFrameRate takes a positive int between 0 and 125, forcing frame rates higher than 125 fps is not supported"
      ) : cl = 0 < C ? Math.floor(1e3 / C) : 5;
    }, _.unstable_getCurrentPriorityLevel = function() {
      return j;
    }, _.unstable_next = function(C) {
      switch (j) {
        case 1:
        case 2:
        case 3:
          var X = 3;
          break;
        default:
          X = j;
      }
      var V = j;
      j = X;
      try {
        return C();
      } finally {
        j = V;
      }
    }, _.unstable_requestPaint = function() {
      B = !0;
    }, _.unstable_runWithPriority = function(C, X) {
      switch (C) {
        case 1:
        case 2:
        case 3:
        case 4:
        case 5:
          break;
        default:
          C = 3;
      }
      var V = j;
      j = C;
      try {
        return X();
      } finally {
        j = V;
      }
    }, _.unstable_scheduleCallback = function(C, X, V) {
      var hl = _.unstable_now();
      switch (typeof V == "object" && V !== null ? (V = V.delay, V = typeof V == "number" && 0 < V ? hl + V : hl) : V = hl, C) {
        case 1:
          var sl = -1;
          break;
        case 2:
          sl = 250;
          break;
        case 5:
          sl = 1073741823;
          break;
        case 4:
          sl = 1e4;
          break;
        default:
          sl = 5e3;
      }
      return sl = V + sl, C = {
        id: p++,
        callback: X,
        priorityLevel: C,
        startTime: V,
        expirationTime: sl,
        sortIndex: -1
      }, V > hl ? (C.sortIndex = V, g(tl, C), z(F) === null && C === z(tl) && (Ul ? (il(W), W = -1) : Ul = !0, ql(Il, V - hl))) : (C.sortIndex = sl, g(F, C), zl || El || (zl = !0, $l || ($l = !0, ot()))), C;
    }, _.unstable_shouldYield = Et, _.unstable_wrapCallback = function(C) {
      var X = j;
      return function() {
        var V = j;
        j = X;
        try {
          return C.apply(this, arguments);
        } finally {
          j = V;
        }
      };
    };
  })(Do)), Do;
}
var cv;
function Dh() {
  return cv || (cv = 1, No.exports = Nh()), No.exports;
}
var Co = { exports: {} }, Fl = {};
/**
 * @license React
 * react-dom.production.js
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
var fv;
function Ch() {
  if (fv) return Fl;
  fv = 1;
  var _ = po();
  function g(p) {
    var b = "https://react.dev/errors/" + p;
    if (1 < arguments.length) {
      b += "?args[]=" + encodeURIComponent(arguments[1]);
      for (var j = 2; j < arguments.length; j++)
        b += "&args[]=" + encodeURIComponent(arguments[j]);
    }
    return "Minified React error #" + p + "; visit " + b + " for the full message or use the non-minified dev environment for full errors and additional helpful warnings.";
  }
  function z() {
  }
  var r = {
    d: {
      f: z,
      r: function() {
        throw Error(g(522));
      },
      D: z,
      C: z,
      L: z,
      m: z,
      X: z,
      S: z,
      M: z
    },
    p: 0,
    findDOMNode: null
  }, D = Symbol.for("react.portal"), w = Symbol.for("react.recoverable"), Q = Symbol.for("react.optimistic_key");
  function x(p, b, j) {
    var El = 3 < arguments.length && arguments[3] !== void 0 ? arguments[3] : null;
    return {
      $$typeof: D,
      key: El == null ? null : El === Q ? Q : "" + El,
      children: p,
      containerInfo: b,
      implementation: j
    };
  }
  var F = _.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  function tl(p, b) {
    if (p === "font") return "";
    if (typeof b == "string")
      return b === "use-credentials" ? b : "";
  }
  return Fl.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = r, Fl.browser = function(p) {
    return { $$typeof: w, _reason: p };
  }, Fl.createPortal = function(p, b) {
    var j = 2 < arguments.length && arguments[2] !== void 0 ? arguments[2] : null;
    if (!b || b.nodeType !== 1 && b.nodeType !== 9 && b.nodeType !== 11)
      throw Error(g(299));
    return x(p, b, null, j);
  }, Fl.flushSync = function(p) {
    var b = F.T, j = r.p;
    try {
      if (F.T = null, r.p = 2, p) return p();
    } finally {
      F.T = b, r.p = j, r.d.f();
    }
  }, Fl.preconnect = function(p, b) {
    typeof p == "string" && (b ? (b = b.crossOrigin, b = typeof b == "string" ? b === "use-credentials" ? b : "" : void 0) : b = null, r.d.C(p, b));
  }, Fl.prefetchDNS = function(p) {
    typeof p == "string" && r.d.D(p);
  }, Fl.preinit = function(p, b) {
    if (typeof p == "string" && b && typeof b.as == "string") {
      var j = b.as, El = tl(j, b.crossOrigin), zl = typeof b.integrity == "string" ? b.integrity : void 0, Ul = typeof b.fetchPriority == "string" ? b.fetchPriority : void 0;
      j === "style" ? r.d.S(
        p,
        typeof b.precedence == "string" ? b.precedence : void 0,
        {
          crossOrigin: El,
          integrity: zl,
          fetchPriority: Ul
        }
      ) : j === "script" && r.d.X(p, {
        crossOrigin: El,
        integrity: zl,
        fetchPriority: Ul,
        nonce: typeof b.nonce == "string" ? b.nonce : void 0
      });
    }
  }, Fl.preinitModule = function(p, b) {
    if (typeof p == "string")
      if (typeof b == "object" && b !== null) {
        if (b.as == null || b.as === "script") {
          var j = tl(
            b.as,
            b.crossOrigin
          );
          r.d.M(p, {
            crossOrigin: j,
            integrity: typeof b.integrity == "string" ? b.integrity : void 0,
            nonce: typeof b.nonce == "string" ? b.nonce : void 0,
            fetchPriority: typeof b.fetchPriority == "string" ? b.fetchPriority : void 0
          });
        }
      } else b == null && r.d.M(p);
  }, Fl.preload = function(p, b) {
    if (typeof p == "string" && typeof b == "object" && b !== null && typeof b.as == "string") {
      var j = b.as, El = tl(j, b.crossOrigin);
      r.d.L(p, j, {
        crossOrigin: El,
        integrity: typeof b.integrity == "string" ? b.integrity : void 0,
        nonce: typeof b.nonce == "string" ? b.nonce : void 0,
        type: typeof b.type == "string" ? b.type : void 0,
        fetchPriority: typeof b.fetchPriority == "string" ? b.fetchPriority : void 0,
        referrerPolicy: typeof b.referrerPolicy == "string" ? b.referrerPolicy : void 0,
        imageSrcSet: typeof b.imageSrcSet == "string" ? b.imageSrcSet : void 0,
        imageSizes: typeof b.imageSizes == "string" ? b.imageSizes : void 0,
        media: typeof b.media == "string" ? b.media : void 0
      });
    }
  }, Fl.preloadModule = function(p, b) {
    if (typeof p == "string")
      if (b) {
        var j = tl(b.as, b.crossOrigin);
        r.d.m(p, {
          as: typeof b.as == "string" && b.as !== "script" ? b.as : void 0,
          crossOrigin: j,
          integrity: typeof b.integrity == "string" ? b.integrity : void 0,
          nonce: typeof b.nonce == "string" ? b.nonce : void 0,
          fetchPriority: typeof b.fetchPriority == "string" ? b.fetchPriority : void 0
        });
      } else r.d.m(p);
  }, Fl.requestFormReset = function(p) {
    r.d.r(p);
  }, Fl.unstable_batchedUpdates = function(p, b) {
    return p(b);
  }, Fl.useFormState = function(p, b, j) {
    return F.H.useFormState(p, b, j);
  }, Fl.useFormStatus = function() {
    return F.H.useHostTransitionStatus();
  }, Fl.version = "19.3.1", Fl;
}
var ov;
function Uh() {
  if (ov) return Co.exports;
  ov = 1;
  function _() {
    if (!(typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ > "u" || typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE != "function"))
      try {
        __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(_);
      } catch (g) {
        console.error(g);
      }
  }
  return _(), Co.exports = Ch(), Co.exports;
}
/**
 * @license React
 * react-dom-client.production.js
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
var sv;
function Mh() {
  if (sv) return fn;
  sv = 1;
  var _ = Dh(), g = po(), z = Uh();
  function r(l) {
    var t = "https://react.dev/errors/" + l;
    if (1 < arguments.length) {
      t += "?args[]=" + encodeURIComponent(arguments[1]);
      for (var u = 2; u < arguments.length; u++)
        t += "&args[]=" + encodeURIComponent(arguments[u]);
    }
    return "Minified React error #" + l + "; visit " + t + " for the full message or use the non-minified dev environment for full errors and additional helpful warnings.";
  }
  function D(l) {
    return !(!l || l.nodeType !== 1 && l.nodeType !== 9 && l.nodeType !== 11);
  }
  function w(l) {
    for (var t = l, u = t; u && !u.alternate; )
      t = u, (t.flags & 4098) !== 0 && (l = t.return), u = t.return;
    for (; t.return; ) t = t.return;
    return t.tag === 3 ? l : null;
  }
  function Q(l) {
    if (l.tag === 13) {
      var t = l.memoizedState;
      if (t === null && (l = l.alternate, l !== null && (t = l.memoizedState)), t !== null) return t.dehydrated;
    }
    return null;
  }
  function x(l) {
    if (l.tag === 31) {
      var t = l.memoizedState;
      if (t === null && (l = l.alternate, l !== null && (t = l.memoizedState)), t !== null) return t.dehydrated;
    }
    return null;
  }
  function F(l) {
    if (w(l) !== l)
      throw Error(r(188));
  }
  function tl(l) {
    var t = l.alternate;
    if (!t) {
      if (t = w(l), t === null) throw Error(r(188));
      return t !== l ? null : l;
    }
    for (var u = l, e = t; ; ) {
      var a = u.return;
      if (a === null) break;
      var n = a.alternate;
      if (n === null) {
        if (e = a.return, e !== null) {
          u = e;
          continue;
        }
        break;
      }
      if (a.child === n.child) {
        for (n = a.child; n; ) {
          if (n === u) return F(a), l;
          if (n === e) return F(a), t;
          n = n.sibling;
        }
        throw Error(r(188));
      }
      if (u.return !== e.return) u = a, e = n;
      else {
        for (var i = !1, c = a.child; c; ) {
          if (c === u) {
            i = !0, u = a, e = n;
            break;
          }
          if (c === e) {
            i = !0, e = a, u = n;
            break;
          }
          c = c.sibling;
        }
        if (!i) {
          for (c = n.child; c; ) {
            if (c === u) {
              i = !0, u = n, e = a;
              break;
            }
            if (c === e) {
              i = !0, e = n, u = a;
              break;
            }
            c = c.sibling;
          }
          if (!i) throw Error(r(189));
        }
      }
      if (u.alternate !== e) throw Error(r(190));
    }
    if (u.tag !== 3) throw Error(r(188));
    return u.stateNode.current === u ? l : t;
  }
  function p(l) {
    var t = l.tag;
    if (t === 5 || t === 26 || t === 27 || t === 6) return l;
    for (l = l.child; l !== null; ) {
      if (t = p(l), t !== null) return t;
      l = l.sibling;
    }
    return null;
  }
  function b(l, t, u, e, a, n) {
    for (; l !== null; ) {
      if ((l.tag === 5 || l.tag === 27 || l.tag === 6) && u(l, e, a, n) || (l.tag !== 22 || l.memoizedState === null) && (t || l.tag !== 5 && l.tag !== 27) && b(
        l.child,
        t,
        u,
        e,
        a,
        n
      ))
        return !0;
      l = l.sibling;
    }
    return !1;
  }
  function j(l) {
    for (l = l.return; l !== null; ) {
      if (l.tag === 3 || l.tag === 5 || l.tag === 27) return l;
      l = l.return;
    }
    return null;
  }
  function El(l) {
    var t = !1;
    for (l = l.return; l !== null && (l.tag === 4 && (t = !0), !(l.tag === 3 || l.tag === 5 || l.tag === 27)); )
      l = l.return;
    return t;
  }
  function zl(l) {
    var t = [null, null], u = j(l);
    return u === null || Ul(
      t,
      l,
      u.child,
      { foundSelf: !1 }
    ), t;
  }
  function Ul(l, t, u, e) {
    for (; u !== null; ) {
      if (u === t) e.foundSelf = !0;
      else if (u.tag === 5 || u.tag === 27 || u.tag === 6) {
        if (e.foundSelf) return l[1] = u, !0;
        l[0] = u;
      } else if ((u.tag !== 22 || u.memoizedState === null) && Ul(
        l,
        t,
        u.child,
        e
      ))
        return !0;
      u = u.sibling;
    }
    return !1;
  }
  function B(l) {
    switch (l.tag) {
      case 5:
      case 27:
      case 6:
        return l.stateNode;
      case 3:
        return l.stateNode.containerInfo;
      default:
        throw Error(r(559));
    }
  }
  var Yl = null, il = null;
  function _l(l, t, u) {
    return l === u ? !0 : l === t ? (Yl = l, !0) : !1;
  }
  function ft(l, t, u) {
    return l === u ? (il = l, !1) : l === t ? (il !== null && (Yl = l), !0) : !1;
  }
  function Il(l) {
    if (l === null) return null;
    do
      l = l === null ? null : l.return;
    while (l && l.tag !== 5 && l.tag !== 27 && l.tag !== 3);
    return l || null;
  }
  function $l(l, t, u) {
    for (var e = 0, a = l; a; a = u(a)) e++;
    a = 0;
    for (var n = t; n; n = u(n)) a++;
    for (; 0 < e - a; ) l = u(l), e--;
    for (; 0 < a - e; ) t = u(t), a--;
    for (; e--; ) {
      if (l === t || t !== null && l === t.alternate)
        return l;
      l = u(l), t = u(t);
    }
    return null;
  }
  var W = Object.assign, cl = Symbol.for("react.element"), Gt = Symbol.for("react.transitional.element"), Et = Symbol.for("react.portal"), _t = Symbol.for("react.fragment"), ot = Symbol.for("react.strict_mode"), Su = Symbol.for("react.profiler"), Fu = Symbol.for("react.consumer"), ql = Symbol.for("react.context"), C = Symbol.for("react.forward_ref"), X = Symbol.for("react.suspense"), V = Symbol.for("react.suspense_list"), hl = Symbol.for("react.memo"), sl = Symbol.for("react.lazy"), Rt = Symbol.for("react.activity"), tu = Symbol.for("react.legacy_hidden"), $u = Symbol.for("react.memo_cache_sentinel"), s = Symbol.for("react.view_transition"), A = Symbol.for("react.recoverable"), Y = Symbol.iterator;
  function q(l) {
    return l === null || typeof l != "object" ? null : (l = Y && l[Y] || l["@@iterator"], typeof l == "function" ? l : null);
  }
  var el = Symbol.for("react.client.reference");
  function al(l) {
    if (l == null) return null;
    if (typeof l == "function")
      return l.$$typeof === el ? null : l.displayName || l.name || null;
    if (typeof l == "string") return l;
    switch (l) {
      case _t:
        return "Fragment";
      case Su:
        return "Profiler";
      case ot:
        return "StrictMode";
      case X:
        return "Suspense";
      case V:
        return "SuspenseList";
      case Rt:
        return "Activity";
      case s:
        return "ViewTransition";
    }
    if (typeof l == "object")
      switch (l.$$typeof) {
        case Et:
          return "Portal";
        case ql:
          return l.displayName || "Context";
        case Fu:
          return (l._context.displayName || "Context") + ".Consumer";
        case C:
          var t = l.render;
          return l = l.displayName, l || (l = t.displayName || t.name || "", l = l !== "" ? "ForwardRef(" + l + ")" : "ForwardRef"), l;
        case hl:
          return t = l.displayName || null, t !== null ? t : al(l.type) || "Memo";
        case sl:
          t = l._payload, l = l._init;
          try {
            return al(l(t));
          } catch {
          }
      }
    return null;
  }
  var fl = Array.isArray, R = g.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, L = z.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, uu = {
    pending: !1,
    data: null,
    method: null,
    action: null
  }, Xi = [], Te = -1;
  function Xt(l) {
    return { current: l };
  }
  function Ql(l) {
    0 > Te || (l.current = Xi[Te], Xi[Te] = null, Te--);
  }
  function Sl(l, t) {
    Te++, Xi[Te] = l.current, l.current = t;
  }
  var Qt = Xt(null), ra = Xt(null), bu = Xt(null), on = Xt(null);
  function sn(l, t) {
    switch (Sl(bu, t), Sl(ra, l), Sl(Qt, null), t.nodeType) {
      case 9:
      case 11:
        l = (l = t.documentElement) && (l = l.namespaceURI) ? d0(l) : 0;
        break;
      default:
        if (l = t.tagName, t = t.namespaceURI)
          t = d0(t), l = r0(t, l);
        else
          switch (l) {
            case "svg":
              l = 1;
              break;
            case "math":
              l = 2;
              break;
            default:
              l = 0;
          }
    }
    Ql(Qt), Sl(Qt, l);
  }
  function Ee() {
    Ql(Qt), Ql(ra), Ql(bu);
  }
  function Qi(l) {
    var t = l.memoizedState;
    t !== null && (fa._currentValue = t.memoizedState, Sl(on, l)), t = Qt.current;
    var u = r0(t, l.type);
    t !== u && (Sl(ra, l), Sl(Qt, u));
  }
  function dn(l) {
    ra.current === l && (Ql(Qt), Ql(ra)), on.current === l && (Ql(on), fa._currentValue = uu);
  }
  var Vi, Ro;
  function Tu(l) {
    if (Vi === void 0)
      try {
        throw Error();
      } catch (u) {
        var t = u.stack.trim().match(/\n( *(at )?)/);
        Vi = t && t[1] || "", Ro = -1 < u.stack.indexOf(`
    at`) ? " (<anonymous>)" : -1 < u.stack.indexOf("@") ? "@unknown:0:0" : "";
      }
    return `
` + Vi + l + Ro;
  }
  var Li = !1;
  function Zi(l, t) {
    if (!l || Li) return "";
    Li = !0;
    var u = Error.prepareStackTrace;
    Error.prepareStackTrace = void 0;
    try {
      var e = {
        DetermineComponentFrameRoot: function() {
          try {
            if (t) {
              var E = function() {
                throw Error();
              };
              if (Object.defineProperty(E.prototype, "props", {
                set: function() {
                  throw Error();
                }
              }), typeof Reflect == "object" && Reflect.construct) {
                try {
                  Reflect.construct(E, []);
                } catch (N) {
                  var d = N;
                }
                Reflect.construct(l, [], E);
              } else {
                try {
                  E.call();
                } catch (N) {
                  d = N;
                }
                E = !1;
                try {
                  var h = Object.getOwnPropertyDescriptor(
                    l.prototype,
                    "props"
                  );
                  Object.defineProperty(l.prototype, "props", {
                    configurable: !0,
                    set: function() {
                      throw Error();
                    }
                  }), E = !0, new l();
                } finally {
                  E && (h !== void 0 ? Object.defineProperty(l.prototype, "props", h) : delete l.prototype.props);
                }
              }
            } else {
              try {
                throw Error();
              } catch (N) {
                d = N;
              }
              (E = l()) && typeof E.catch == "function" && E.catch(function() {
              });
            }
          } catch (N) {
            if (N && d && typeof N.stack == "string")
              return [N.stack, d.stack];
          }
          return [null, null];
        }
      };
      e.DetermineComponentFrameRoot.displayName = "DetermineComponentFrameRoot";
      var a = Object.getOwnPropertyDescriptor(
        e.DetermineComponentFrameRoot,
        "name"
      );
      a && a.configurable && Object.defineProperty(
        e.DetermineComponentFrameRoot,
        "name",
        { value: "DetermineComponentFrameRoot" }
      );
      var n = e.DetermineComponentFrameRoot(), i = n[0], c = n[1];
      if (i && c) {
        var f = i.split(`
`), y = c.split(`
`);
        for (a = e = 0; e < f.length && !f[e].includes("DetermineComponentFrameRoot"); )
          e++;
        for (; a < y.length && !y[a].includes(
          "DetermineComponentFrameRoot"
        ); )
          a++;
        if (e === f.length || a === y.length)
          for (e = f.length - 1, a = y.length - 1; 1 <= e && 0 <= a && f[e] !== y[a]; )
            a--;
        for (; 1 <= e && 0 <= a; e--, a--)
          if (f[e] !== y[a]) {
            if (e !== 1 || a !== 1)
              do
                if (e--, a--, 0 > a || f[e] !== y[a]) {
                  var S = `
` + f[e].replace(" at new ", " at ");
                  return l.displayName && S.includes("<anonymous>") && (S = S.replace("<anonymous>", l.displayName)), S;
                }
              while (1 <= e && 0 <= a);
            break;
          }
      }
    } finally {
      Li = !1, Error.prepareStackTrace = u;
    }
    return (u = l ? l.displayName || l.name : "") ? Tu(u) : "";
  }
  function Ov(l, t) {
    switch (l.tag) {
      case 26:
      case 27:
      case 5:
        return Tu(l.type);
      case 16:
        return Tu("Lazy");
      case 13:
        return l.child !== t && t !== null ? Tu("Suspense Fallback") : Tu("Suspense");
      case 19:
        return Tu("SuspenseList");
      case 0:
      case 15:
        return Zi(l.type, !1);
      case 11:
        return Zi(l.type.render, !1);
      case 1:
        return Zi(l.type, !0);
      case 31:
        return Tu("Activity");
      case 30:
        return Tu("ViewTransition");
      default:
        return "";
    }
  }
  function Ho(l) {
    try {
      var t = "", u = null;
      do
        t += Ov(l, u), u = l, l = l.return;
      while (l);
      return t;
    } catch (e) {
      return `
Error generating stack: ` + e.message + `
` + e.stack;
    }
  }
  var Ki = Object.prototype.hasOwnProperty, Ji = _.unstable_scheduleCallback, wi = _.unstable_cancelCallback, Nv = _.unstable_shouldYield, Dv = _.unstable_requestPaint, st = _.unstable_now, Cv = _.unstable_getCurrentPriorityLevel, jo = _.unstable_ImmediatePriority, Yo = _.unstable_UserBlockingPriority, rn = _.unstable_NormalPriority, Uv = _.unstable_LowPriority, qo = _.unstable_IdlePriority, Mv = _.log, pv = _.unstable_setDisableYieldValue, va = null, dt = null;
  function Eu(l) {
    if (typeof Mv == "function" && pv(l), dt && typeof dt.setStrictMode == "function")
      try {
        dt.setStrictMode(va, l);
      } catch {
      }
  }
  var rt = Math.clz32 ? Math.clz32 : jv, Rv = Math.log, Hv = Math.LN2;
  function jv(l) {
    return l >>>= 0, l === 0 ? 32 : 31 - (Rv(l) / Hv | 0) | 0;
  }
  var vn = 256, yn = 262144, mn = 4194304;
  function Wu(l) {
    var t = l & 42;
    if (t !== 0) return t;
    switch (l & -l) {
      case 1:
        return 1;
      case 2:
        return 2;
      case 4:
        return 4;
      case 8:
        return 8;
      case 16:
        return 16;
      case 32:
        return 32;
      case 64:
        return 64;
      case 128:
        return 128;
      case 256:
      case 512:
      case 1024:
      case 2048:
      case 4096:
      case 8192:
      case 16384:
      case 32768:
      case 65536:
      case 131072:
        return l & -l;
      case 262144:
      case 524288:
      case 1048576:
      case 2097152:
        return l & 3932160;
      case 4194304:
      case 8388608:
      case 16777216:
      case 33554432:
        return l & 62914560;
      case 67108864:
        return 67108864;
      case 134217728:
        return 134217728;
      case 268435456:
        return 268435456;
      case 536870912:
        return 536870912;
      case 1073741824:
        return 0;
      default:
        return l;
    }
  }
  function hn(l, t, u) {
    var e = l.pendingLanes;
    if (e === 0) return 0;
    var a = 0, n = l.suspendedLanes, i = l.pingedLanes;
    l = l.warmLanes;
    var c = e & 134217727;
    return c !== 0 ? (e = c & ~n, e !== 0 ? a = Wu(e) : (i &= c, i !== 0 ? a = Wu(i) : u || (u = c & ~l, u !== 0 && (a = Wu(u))))) : (c = e & ~n, c !== 0 ? a = Wu(c) : i !== 0 ? a = Wu(i) : u || (u = e & ~l, u !== 0 && (a = Wu(u)))), a === 0 ? 0 : t !== 0 && t !== a && (t & n) === 0 && (n = a & -a, u = t & -t, n >= u || n === 32 && (u & 4194048) !== 0) ? t : a;
  }
  function ya(l, t) {
    return (l.pendingLanes & ~(l.suspendedLanes & ~l.pingedLanes) & t) === 0;
  }
  function Bo(l, t) {
    (t & 8) !== 0 && (t |= t & 32);
    var u = l.entangledLanes;
    if (u !== 0)
      for (l = l.entanglements, u &= t; 0 < u; ) {
        var e = 31 - rt(u), a = 1 << e;
        t |= l[e], u &= ~a;
      }
    return t;
  }
  function Yv(l, t) {
    switch (l) {
      case 1:
      case 2:
      case 4:
      case 8:
      case 64:
        return t + 250;
      case 16:
      case 32:
      case 128:
      case 256:
      case 512:
      case 1024:
      case 2048:
      case 4096:
      case 8192:
      case 16384:
      case 32768:
      case 65536:
      case 131072:
      case 262144:
      case 524288:
      case 1048576:
      case 2097152:
        return t + 5e3;
      case 4194304:
      case 8388608:
      case 16777216:
      case 33554432:
        return -1;
      case 67108864:
      case 134217728:
      case 268435456:
      case 536870912:
      case 1073741824:
        return -1;
      default:
        return -1;
    }
  }
  function xo() {
    var l = mn;
    return mn <<= 1, (mn & 62914560) === 0 && (mn = 4194304), l;
  }
  function Fi(l) {
    for (var t = [], u = 0; 31 > u; u++) t.push(l);
    return t;
  }
  function ma(l, t) {
    l.pendingLanes |= t, t !== 268435456 && (l.suspendedLanes = 0, l.pingedLanes = 0, l.warmLanes = 0);
  }
  function qv(l, t, u, e, a, n) {
    var i = l.pendingLanes;
    l.pendingLanes = u, l.suspendedLanes = 0, l.pingedLanes = 0, l.warmLanes = 0, l.expiredLanes &= u, l.entangledLanes &= u, l.errorRecoveryDisabledLanes &= u, l.shellSuspendCounter = 0;
    var c = l.entanglements, f = l.expirationTimes, y = l.hiddenUpdates;
    for (u = i & ~u; 0 < u; ) {
      var S = 31 - rt(u), E = 1 << S;
      c[S] = 0, f[S] = -1;
      var d = y[S];
      if (d !== null)
        for (y[S] = null, S = 0; S < d.length; S++) {
          var h = d[S];
          h !== null && (h.lane &= -536870913);
        }
      u &= ~E;
    }
    e !== 0 && Go(l, e, 0), n !== 0 && a === 0 && l.tag !== 0 && (l.suspendedLanes |= n & ~(i & ~t));
  }
  function Go(l, t, u) {
    l.pendingLanes |= t, l.suspendedLanes &= ~t;
    var e = 31 - rt(t);
    l.entangledLanes |= t, l.entanglements[e] = l.entanglements[e] | 1073741824 | u & 261930;
  }
  function Xo(l, t) {
    var u = l.entangledLanes |= t;
    for (l = l.entanglements; u; ) {
      var e = 31 - rt(u), a = 1 << e;
      a & t | l[e] & t && (l[e] |= t), u &= ~a;
    }
  }
  function Qo(l, t) {
    var u = t & -t;
    return u = (u & 42) !== 0 ? 1 : $i(u), (u & (l.suspendedLanes | t)) !== 0 ? 0 : u;
  }
  function $i(l) {
    switch (l) {
      case 2:
        l = 1;
        break;
      case 8:
        l = 4;
        break;
      case 32:
        l = 16;
        break;
      case 256:
      case 512:
      case 1024:
      case 2048:
      case 4096:
      case 8192:
      case 16384:
      case 32768:
      case 65536:
      case 131072:
      case 262144:
      case 524288:
      case 1048576:
      case 2097152:
      case 4194304:
      case 8388608:
      case 16777216:
      case 33554432:
        l = 128;
        break;
      case 268435456:
        l = 134217728;
        break;
      default:
        l = 0;
    }
    return l;
  }
  function Wi(l) {
    return l &= -l, 2 < l ? 8 < l ? (l & 134217727) !== 0 ? 32 : 268435456 : 8 : 2;
  }
  function Vo() {
    var l = L.p;
    return l !== 0 ? l : (l = window.event, l === void 0 ? 32 : $0(l.type));
  }
  function Lo(l, t) {
    var u = L.p;
    try {
      return L.p = l, t();
    } finally {
      L.p = u;
    }
  }
  var eu = Math.random().toString(36).slice(2), Vl = "__reactFiber$" + eu, ut = "__reactProps$" + eu, _e = "__reactContainer$" + eu, Zo = "__reactEvents$" + eu, Bv = "__reactListeners$" + eu, xv = "__reactHandles$" + eu, Ko = "__reactResources$" + eu, ha = "__reactMarker$" + eu, gn = "__reactLoad$" + eu;
  function Sn(l) {
    delete l[Vl], delete l[ut], delete l[Bv], delete l[xv];
  }
  function Iu(l) {
    var t;
    if (t = l[Vl]) return t;
    for (var u = l.parentNode; u; ) {
      if (t = u[_e] || u[Vl]) {
        if (u = t.alternate, t.child !== null || u !== null && u.child !== null)
          for (l = U0(l); l !== null; ) {
            if (u = l[Vl]) return u;
            l = U0(l);
          }
        return t;
      }
      l = u, u = l.parentNode;
    }
    return null;
  }
  function Ae(l) {
    if (l = l[Vl] || l[_e]) {
      var t = l.tag;
      if (t === 5 || t === 6 || t === 13 || t === 31 || t === 26 || t === 27 || t === 3)
        return l;
    }
    return null;
  }
  function ga(l) {
    var t = l.tag;
    if (t === 5 || t === 26 || t === 27 || t === 6) return l.stateNode;
    throw Error(r(33));
  }
  function ze(l) {
    var t = l[Ko];
    return t || (t = l[Ko] = { hoistableStyles: /* @__PURE__ */ new Map(), hoistableScripts: /* @__PURE__ */ new Map() }), t;
  }
  function Bl(l) {
    l[ha] = !0;
  }
  function Jo(l) {
    l[gn] = void 0;
  }
  var wo = /* @__PURE__ */ new Set(), Fo = {};
  function ku(l, t) {
    Oe(l, t), Oe(l + "Capture", t);
  }
  function Oe(l, t) {
    for (Fo[l] = t, l = 0; l < t.length; l++)
      wo.add(t[l]);
  }
  var Gv = RegExp(
    "^[:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD][:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040]*$"
  ), $o = {}, Wo = {};
  function Xv(l) {
    return Ki.call(Wo, l) ? !0 : Ki.call($o, l) ? !1 : Gv.test(l) ? Wo[l] = !0 : ($o[l] = !0, !1);
  }
  var nl = !1;
  function Io() {
    var l = nl;
    return nl = !1, l;
  }
  function bn(l, t, u) {
    if (Xv(t))
      if (u === null) l.removeAttribute(t);
      else {
        switch (typeof u) {
          case "undefined":
          case "function":
          case "symbol":
            l.removeAttribute(t);
            return;
          case "boolean":
            var e = t.toLowerCase().slice(0, 5);
            if (e !== "data-" && e !== "aria-") {
              l.removeAttribute(t);
              return;
            }
        }
        l.setAttribute(t, u);
      }
  }
  function Tn(l, t, u) {
    if (u === null) l.removeAttribute(t);
    else {
      switch (typeof u) {
        case "undefined":
        case "function":
        case "symbol":
        case "boolean":
          l.removeAttribute(t);
          return;
      }
      l.setAttribute(t, u);
    }
  }
  function au(l, t, u, e) {
    if (e === null) l.removeAttribute(u);
    else {
      switch (typeof e) {
        case "undefined":
        case "function":
        case "symbol":
        case "boolean":
          l.removeAttribute(u);
          return;
      }
      l.setAttributeNS(t, u, e);
    }
  }
  function vt(l) {
    switch (typeof l) {
      case "bigint":
      case "boolean":
      case "number":
      case "string":
      case "undefined":
        return l;
      case "object":
        return l;
      default:
        return "";
    }
  }
  function ko(l) {
    var t = l.type;
    return (l = l.nodeName) && l.toLowerCase() === "input" && (t === "checkbox" || t === "radio");
  }
  function Qv(l, t, u) {
    var e = Object.getOwnPropertyDescriptor(
      l.constructor.prototype,
      t
    );
    if (!l.hasOwnProperty(t) && typeof e < "u" && typeof e.get == "function" && typeof e.set == "function") {
      var a = e.get, n = e.set;
      return Object.defineProperty(l, t, {
        configurable: !0,
        get: function() {
          return a.call(this);
        },
        set: function(i) {
          u = "" + i, n.call(this, i);
        }
      }), Object.defineProperty(l, t, {
        enumerable: e.enumerable
      }), {
        getValue: function() {
          return u;
        },
        setValue: function(i) {
          u = "" + i;
        },
        stopTracking: function() {
          l._valueTracker = null, delete l[t];
        }
      };
    }
  }
  function Ii(l) {
    if (!l._valueTracker) {
      var t = ko(l) ? "checked" : "value";
      l._valueTracker = Qv(
        l,
        t,
        "" + l[t]
      );
    }
  }
  function Po(l) {
    if (!l) return !1;
    var t = l._valueTracker;
    if (!t) return !0;
    var u = t.getValue(), e = "";
    return l && (e = ko(l) ? l.checked ? "true" : "false" : l.value), l = e, l !== u ? (t.setValue(l), !0) : !1;
  }
  var Vv = /[\n"\\]/g;
  function At(l) {
    return l.replace(
      Vv,
      function(t) {
        return "\\" + t.charCodeAt(0).toString(16) + " ";
      }
    );
  }
  function ki(l, t, u, e, a, n, i, c) {
    l.name = "", i != null && typeof i != "function" && typeof i != "symbol" && typeof i != "boolean" ? l.type = i : l.removeAttribute("type"), t != null ? i === "number" ? (t === 0 && l.value === "" || l.value != t) && (l.value = "" + vt(t)) : l.value !== "" + vt(t) && (l.value = "" + vt(t)) : i !== "submit" && i !== "reset" || l.removeAttribute("value"), t != null ? i === "number" && l.value == t ? Pi(l, vt(l.value)) : Pi(l, vt(t)) : u != null ? Pi(l, vt(u)) : e != null && l.removeAttribute("value"), a == null && n != null && (l.defaultChecked = !!n), a != null && (l.checked = a && typeof a != "function" && typeof a != "symbol"), c != null && typeof c != "function" && typeof c != "symbol" && typeof c != "boolean" ? l.name = "" + vt(c) : l.removeAttribute("name");
  }
  function ls(l, t, u, e, a, n, i, c) {
    if (n != null && typeof n != "function" && typeof n != "symbol" && typeof n != "boolean" && (l.type = n), t != null || u != null) {
      if (!(n !== "submit" && n !== "reset" || t != null)) {
        Ii(l);
        return;
      }
      u = u != null ? "" + vt(u) : "", t = t != null ? "" + vt(t) : u, c || t === l.value || (l.value = t), l.defaultValue = t;
    }
    e = e ?? a, e = typeof e != "function" && typeof e != "symbol" && !!e, l.checked = c ? l.checked : !!e, l.defaultChecked = !!e, i != null && typeof i != "function" && typeof i != "symbol" && typeof i != "boolean" && (l.name = i), Ii(l);
  }
  function Pi(l, t) {
    l.defaultValue !== "" + t && (l.defaultValue = "" + t);
  }
  function Ne(l, t, u, e) {
    if (l = l.options, t) {
      t = {};
      for (var a = 0; a < u.length; a++)
        t["$" + u[a]] = !0;
      for (u = 0; u < l.length; u++)
        a = t.hasOwnProperty("$" + l[u].value), l[u].selected !== a && (l[u].selected = a), a && e && (l[u].defaultSelected = !0);
    } else {
      for (u = "" + vt(u), t = null, a = 0; a < l.length; a++) {
        if (l[a].value === u) {
          l[a].selected = !0, e && (l[a].defaultSelected = !0);
          return;
        }
        t !== null || l[a].disabled || (t = l[a]);
      }
      t !== null && (t.selected = !0);
    }
  }
  function ts(l, t, u) {
    if (t != null && (t = "" + vt(t), t !== l.value && (l.value = t), u == null)) {
      l.defaultValue !== t && (l.defaultValue = t);
      return;
    }
    l.defaultValue = u != null ? "" + vt(u) : "";
  }
  function us(l, t, u, e) {
    if (t == null) {
      if (e != null) {
        if (u != null) throw Error(r(92));
        if (fl(e)) {
          if (1 < e.length) throw Error(r(93));
          e = e[0];
        }
        u = e;
      }
      u == null && (u = ""), t = u;
    }
    u = vt(t), l.defaultValue = u, e = l.textContent, e === u && e !== "" && e !== null && (l.value = e), Ii(l);
  }
  function De(l, t) {
    if (t) {
      var u = l.firstChild;
      if (u && u === l.lastChild && u.nodeType === 3) {
        u.nodeValue = t;
        return;
      }
    }
    l.textContent = t;
  }
  var Lv = new Set(
    "animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth MozAnimationIterationCount MozBoxFlex MozBoxFlexGroup MozLineClamp msAnimationIterationCount msFlex msZoom msFlexGrow msFlexNegative msFlexOrder msFlexPositive msFlexShrink msGridColumn msGridColumnSpan msGridRow msGridRowSpan WebkitAnimationIterationCount WebkitBoxFlex WebKitBoxFlexGroup WebkitBoxOrdinalGroup WebkitColumnCount WebkitColumns WebkitFlex WebkitFlexGrow WebkitFlexPositive WebkitFlexShrink WebkitLineClamp".split(
      " "
    )
  );
  function es(l, t, u) {
    var e = t.indexOf("--") === 0;
    u == null || typeof u == "boolean" || u === "" ? e ? l.setProperty(t, "") : t === "float" ? l.cssFloat = "" : l[t] = "" : e ? l.setProperty(t, u) : typeof u != "number" || u === 0 || Lv.has(t) ? t === "float" ? l.cssFloat = u : l[t] = ("" + u).trim() : l[t] = u + "px";
  }
  function as(l, t, u) {
    if (t != null && typeof t != "object")
      throw Error(r(62));
    if (l = l.style, u != null) {
      for (var e in u)
        !u.hasOwnProperty(e) || t != null && t.hasOwnProperty(e) || (e.indexOf("--") === 0 ? l.setProperty(e, "") : e === "float" ? l.cssFloat = "" : l[e] = "", nl = !0);
      for (var a in t)
        e = t[a], t.hasOwnProperty(a) && u[a] !== e && (es(l, a, e), nl = !0);
    } else
      for (var n in t)
        t.hasOwnProperty(n) && es(l, n, t[n]);
  }
  function lc(l) {
    if (l.indexOf("-") === -1) return !1;
    switch (l) {
      case "annotation-xml":
      case "color-profile":
      case "font-face":
      case "font-face-src":
      case "font-face-uri":
      case "font-face-format":
      case "font-face-name":
      case "missing-glyph":
        return !1;
      default:
        return !0;
    }
  }
  var Zv = /* @__PURE__ */ new Map([
    ["acceptCharset", "accept-charset"],
    ["htmlFor", "for"],
    ["httpEquiv", "http-equiv"],
    ["crossOrigin", "crossorigin"],
    ["accentHeight", "accent-height"],
    ["alignmentBaseline", "alignment-baseline"],
    ["arabicForm", "arabic-form"],
    ["baselineShift", "baseline-shift"],
    ["capHeight", "cap-height"],
    ["clipPath", "clip-path"],
    ["clipRule", "clip-rule"],
    ["colorInterpolation", "color-interpolation"],
    ["colorInterpolationFilters", "color-interpolation-filters"],
    ["colorProfile", "color-profile"],
    ["colorRendering", "color-rendering"],
    ["dominantBaseline", "dominant-baseline"],
    ["enableBackground", "enable-background"],
    ["fillOpacity", "fill-opacity"],
    ["fillRule", "fill-rule"],
    ["floodColor", "flood-color"],
    ["floodOpacity", "flood-opacity"],
    ["fontFamily", "font-family"],
    ["fontSize", "font-size"],
    ["fontSizeAdjust", "font-size-adjust"],
    ["fontStretch", "font-stretch"],
    ["fontStyle", "font-style"],
    ["fontVariant", "font-variant"],
    ["fontWeight", "font-weight"],
    ["glyphName", "glyph-name"],
    ["glyphOrientationHorizontal", "glyph-orientation-horizontal"],
    ["glyphOrientationVertical", "glyph-orientation-vertical"],
    ["horizAdvX", "horiz-adv-x"],
    ["horizOriginX", "horiz-origin-x"],
    ["imageRendering", "image-rendering"],
    ["letterSpacing", "letter-spacing"],
    ["lightingColor", "lighting-color"],
    ["markerEnd", "marker-end"],
    ["markerMid", "marker-mid"],
    ["markerStart", "marker-start"],
    ["maskType", "mask-type"],
    ["overlinePosition", "overline-position"],
    ["overlineThickness", "overline-thickness"],
    ["paintOrder", "paint-order"],
    ["panose-1", "panose-1"],
    ["pointerEvents", "pointer-events"],
    ["renderingIntent", "rendering-intent"],
    ["shapeRendering", "shape-rendering"],
    ["stopColor", "stop-color"],
    ["stopOpacity", "stop-opacity"],
    ["strikethroughPosition", "strikethrough-position"],
    ["strikethroughThickness", "strikethrough-thickness"],
    ["strokeDasharray", "stroke-dasharray"],
    ["strokeDashoffset", "stroke-dashoffset"],
    ["strokeLinecap", "stroke-linecap"],
    ["strokeLinejoin", "stroke-linejoin"],
    ["strokeMiterlimit", "stroke-miterlimit"],
    ["strokeOpacity", "stroke-opacity"],
    ["strokeWidth", "stroke-width"],
    ["textAnchor", "text-anchor"],
    ["textDecoration", "text-decoration"],
    ["textRendering", "text-rendering"],
    ["transformOrigin", "transform-origin"],
    ["underlinePosition", "underline-position"],
    ["underlineThickness", "underline-thickness"],
    ["unicodeBidi", "unicode-bidi"],
    ["unicodeRange", "unicode-range"],
    ["unitsPerEm", "units-per-em"],
    ["vAlphabetic", "v-alphabetic"],
    ["vHanging", "v-hanging"],
    ["vIdeographic", "v-ideographic"],
    ["vMathematical", "v-mathematical"],
    ["vectorEffect", "vector-effect"],
    ["vertAdvY", "vert-adv-y"],
    ["vertOriginX", "vert-origin-x"],
    ["vertOriginY", "vert-origin-y"],
    ["wordSpacing", "word-spacing"],
    ["writingMode", "writing-mode"],
    ["xmlnsXlink", "xmlns:xlink"],
    ["xHeight", "x-height"]
  ]), Kv = /^[\u0000-\u001F ]*j[\r\n\t]*a[\r\n\t]*v[\r\n\t]*a[\r\n\t]*s[\r\n\t]*c[\r\n\t]*r[\r\n\t]*i[\r\n\t]*p[\r\n\t]*t[\r\n\t]*:/i;
  function En(l) {
    return Kv.test("" + l) ? "javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')" : l;
  }
  function Vt() {
  }
  var tc = null;
  function uc(l) {
    return l = l.target || l.srcElement || window, l.correspondingUseElement && (l = l.correspondingUseElement), l.nodeType === 3 ? l.parentNode : l;
  }
  var Ce = null, Ue = null;
  function ns(l) {
    var t = Ae(l);
    if (t && (l = t.stateNode)) {
      var u = l[ut] || null;
      l: switch (l = t.stateNode, t.type) {
        case "input":
          if (ki(
            l,
            u.value,
            u.defaultValue,
            u.defaultValue,
            u.checked,
            u.defaultChecked,
            u.type,
            u.name
          ), t = u.name, u.type === "radio" && t != null) {
            for (u = l; u.parentNode; ) u = u.parentNode;
            for (u = u.querySelectorAll(
              'input[name="' + At(
                "" + t
              ) + '"][type="radio"]'
            ), t = 0; t < u.length; t++) {
              var e = u[t];
              if (e !== l && e.form === l.form) {
                var a = e[ut] || null;
                if (!a) throw Error(r(90));
                ki(
                  e,
                  a.value,
                  a.defaultValue,
                  a.defaultValue,
                  a.checked,
                  a.defaultChecked,
                  a.type,
                  a.name
                );
              }
            }
            for (t = 0; t < u.length; t++)
              e = u[t], e.form === l.form && Po(e);
          }
          break l;
        case "textarea":
          ts(l, u.value, u.defaultValue);
          break l;
        case "select":
          t = u.value, t != null && Ne(l, !!u.multiple, t, !1);
      }
    }
  }
  var ec = !1;
  function is(l, t, u) {
    if (ec) return l(t, u);
    ec = !0;
    try {
      var e = l(t);
      return e;
    } finally {
      if (ec = !1, (Ce !== null || Ue !== null) && (Ei(), Ce && (t = Ce, l = Ue, Ue = Ce = null, ns(t), l)))
        for (t = 0; t < l.length; t++) ns(l[t]);
    }
  }
  function Sa(l, t) {
    var u = l.stateNode;
    if (u === null) return null;
    var e = u[ut] || null;
    if (e === null) return null;
    u = e[t];
    l: switch (t) {
      case "onClick":
      case "onClickCapture":
      case "onDoubleClick":
      case "onDoubleClickCapture":
      case "onMouseDown":
      case "onMouseDownCapture":
      case "onMouseMove":
      case "onMouseMoveCapture":
      case "onMouseUp":
      case "onMouseUpCapture":
      case "onMouseEnter":
        (e = !e.disabled) || (l = l.type, e = !(l === "button" || l === "input" || l === "select" || l === "textarea")), l = !e;
        break l;
      default:
        l = !1;
    }
    if (l) return null;
    if (u && typeof u != "function")
      throw Error(
        r(231, t, typeof u)
      );
    return u;
  }
  var nu = !(typeof window > "u" || typeof window.document > "u" || typeof window.document.createElement > "u"), ac = !1;
  if (nu)
    try {
      var ba = {};
      Object.defineProperty(ba, "passive", {
        get: function() {
          ac = !0;
        }
      }), window.addEventListener("test", ba, ba), window.removeEventListener("test", ba, ba);
    } catch {
      ac = !1;
    }
  var _u = null, nc = null, _n = null;
  function cs() {
    if (_n) return _n;
    var l, t = nc, u = t.length, e, a = "value" in _u ? _u.value : _u.textContent, n = a.length;
    for (l = 0; l < u && t[l] === a[l]; l++) ;
    var i = u - l;
    for (e = 1; e <= i && t[u - e] === a[n - e]; e++) ;
    return _n = a.slice(l, 1 < e ? 1 - e : void 0);
  }
  function An(l) {
    var t = l.keyCode;
    return "charCode" in l ? (l = l.charCode, l === 0 && t === 13 && (l = 13)) : l = t, l === 10 && (l = 13), 32 <= l || l === 13 ? l : 0;
  }
  function zn() {
    return !0;
  }
  function fs() {
    return !1;
  }
  function kl(l) {
    function t(u, e, a, n, i) {
      this._reactName = u, this._targetInst = a, this.type = e, this.nativeEvent = n, this.target = i, this.currentTarget = null;
      for (var c in l)
        l.hasOwnProperty(c) && (u = l[c], this[c] = u ? u(n) : n[c]);
      return this.isDefaultPrevented = (n.defaultPrevented != null ? n.defaultPrevented : n.returnValue === !1) ? zn : fs, this.isPropagationStopped = fs, this;
    }
    return W(t.prototype, {
      preventDefault: function() {
        this.defaultPrevented = !0;
        var u = this.nativeEvent;
        u && (u.preventDefault ? u.preventDefault() : typeof u.returnValue != "unknown" && (u.returnValue = !1), this.isDefaultPrevented = zn);
      },
      stopPropagation: function() {
        var u = this.nativeEvent;
        u && (u.stopPropagation ? u.stopPropagation() : typeof u.cancelBubble != "unknown" && (u.cancelBubble = !0), this.isPropagationStopped = zn);
      },
      persist: function() {
      },
      isPersistent: zn
    }), t;
  }
  var Au = {
    eventPhase: 0,
    bubbles: 0,
    cancelable: 0,
    timeStamp: function(l) {
      return l.timeStamp || Date.now();
    },
    defaultPrevented: 0,
    isTrusted: 0
  }, On = kl(Au), Ta = W({}, Au, { view: 0, detail: 0 }), Jv = kl(Ta), ic, cc, Ea, Nn = W({}, Ta, {
    screenX: 0,
    screenY: 0,
    clientX: 0,
    clientY: 0,
    pageX: 0,
    pageY: 0,
    ctrlKey: 0,
    shiftKey: 0,
    altKey: 0,
    metaKey: 0,
    getModifierState: oc,
    button: 0,
    buttons: 0,
    relatedTarget: function(l) {
      return l.relatedTarget === void 0 ? l.fromElement === l.srcElement ? l.toElement : l.fromElement : l.relatedTarget;
    },
    movementX: function(l) {
      return "movementX" in l ? l.movementX : (l !== Ea && (Ea && l.type === "mousemove" ? (ic = l.screenX - Ea.screenX, cc = l.screenY - Ea.screenY) : cc = ic = 0, Ea = l), ic);
    },
    movementY: function(l) {
      return "movementY" in l ? l.movementY : cc;
    }
  }), os = kl(Nn), wv = W({}, Nn, { dataTransfer: 0 }), Fv = kl(wv), $v = W({}, Ta, { relatedTarget: 0 }), fc = kl($v), Wv = W({}, Au, {
    animationName: 0,
    elapsedTime: 0,
    pseudoElement: 0
  }), Iv = kl(Wv), kv = W({}, Au, {
    clipboardData: function(l) {
      return "clipboardData" in l ? l.clipboardData : window.clipboardData;
    }
  }), Pv = kl(kv), ly = W({}, Au, { data: 0 }), ss = kl(ly), ty = {
    Esc: "Escape",
    Spacebar: " ",
    Left: "ArrowLeft",
    Up: "ArrowUp",
    Right: "ArrowRight",
    Down: "ArrowDown",
    Del: "Delete",
    Win: "OS",
    Menu: "ContextMenu",
    Apps: "ContextMenu",
    Scroll: "ScrollLock",
    MozPrintableKey: "Unidentified"
  }, uy = {
    8: "Backspace",
    9: "Tab",
    12: "Clear",
    13: "Enter",
    16: "Shift",
    17: "Control",
    18: "Alt",
    19: "Pause",
    20: "CapsLock",
    27: "Escape",
    32: " ",
    33: "PageUp",
    34: "PageDown",
    35: "End",
    36: "Home",
    37: "ArrowLeft",
    38: "ArrowUp",
    39: "ArrowRight",
    40: "ArrowDown",
    45: "Insert",
    46: "Delete",
    112: "F1",
    113: "F2",
    114: "F3",
    115: "F4",
    116: "F5",
    117: "F6",
    118: "F7",
    119: "F8",
    120: "F9",
    121: "F10",
    122: "F11",
    123: "F12",
    144: "NumLock",
    145: "ScrollLock",
    224: "Meta"
  }, ey = {
    Alt: "altKey",
    Control: "ctrlKey",
    Meta: "metaKey",
    Shift: "shiftKey"
  };
  function ay(l) {
    var t = this.nativeEvent;
    return t.getModifierState ? t.getModifierState(l) : (l = ey[l]) ? !!t[l] : !1;
  }
  function oc() {
    return ay;
  }
  var ny = W({}, Ta, {
    key: function(l) {
      if (l.key) {
        var t = ty[l.key] || l.key;
        if (t !== "Unidentified") return t;
      }
      return l.type === "keypress" ? (l = An(l), l === 13 ? "Enter" : String.fromCharCode(l)) : l.type === "keydown" || l.type === "keyup" ? uy[l.keyCode] || "Unidentified" : "";
    },
    code: 0,
    location: 0,
    ctrlKey: 0,
    shiftKey: 0,
    altKey: 0,
    metaKey: 0,
    repeat: 0,
    locale: 0,
    getModifierState: oc,
    charCode: function(l) {
      return l.type === "keypress" ? An(l) : 0;
    },
    keyCode: function(l) {
      return l.type === "keydown" || l.type === "keyup" ? l.keyCode : 0;
    },
    which: function(l) {
      return l.type === "keypress" ? An(l) : l.type === "keydown" || l.type === "keyup" ? l.keyCode : 0;
    }
  }), iy = kl(ny), cy = W({}, Nn, {
    pointerId: 0,
    width: 0,
    height: 0,
    pressure: 0,
    tangentialPressure: 0,
    tiltX: 0,
    tiltY: 0,
    twist: 0,
    pointerType: 0,
    isPrimary: 0
  }), ds = kl(cy), fy = W({}, Au, { submitter: 0 }), oy = kl(fy), sy = W({}, Ta, {
    touches: 0,
    targetTouches: 0,
    changedTouches: 0,
    altKey: 0,
    metaKey: 0,
    ctrlKey: 0,
    shiftKey: 0,
    getModifierState: oc
  }), dy = kl(sy), ry = W({}, Au, {
    propertyName: 0,
    elapsedTime: 0,
    pseudoElement: 0
  }), vy = kl(ry), yy = W({}, Nn, {
    deltaX: function(l) {
      return "deltaX" in l ? l.deltaX : "wheelDeltaX" in l ? -l.wheelDeltaX : 0;
    },
    deltaY: function(l) {
      return "deltaY" in l ? l.deltaY : "wheelDeltaY" in l ? -l.wheelDeltaY : "wheelDelta" in l ? -l.wheelDelta : 0;
    },
    deltaZ: 0,
    deltaMode: 0
  }), my = kl(yy), hy = W({}, Au, {
    newState: 0,
    oldState: 0,
    source: 0
  }), gy = kl(hy), Sy = [9, 13, 27, 32], sc = nu && "CompositionEvent" in window, _a = null;
  nu && "documentMode" in document && (_a = document.documentMode);
  var by = nu && "TextEvent" in window && !_a, rs = nu && (!sc || _a && 8 < _a && 11 >= _a), vs = " ", ys = !1;
  function ms(l, t) {
    switch (l) {
      case "keyup":
        return Sy.indexOf(t.keyCode) !== -1;
      case "keydown":
        return t.keyCode !== 229;
      case "keypress":
      case "mousedown":
      case "focusout":
        return !0;
      default:
        return !1;
    }
  }
  function hs(l) {
    return l = l.detail, typeof l == "object" && "data" in l ? l.data : null;
  }
  var Me = !1;
  function Ty(l, t) {
    switch (l) {
      case "compositionend":
        return hs(t);
      case "keypress":
        return t.which !== 32 ? null : (ys = !0, vs);
      case "textInput":
        return l = t.data, l === vs && ys ? null : l;
      default:
        return null;
    }
  }
  function Ey(l, t) {
    if (Me)
      return l === "compositionend" || !sc && ms(l, t) ? (l = cs(), _n = nc = _u = null, Me = !1, l) : null;
    switch (l) {
      case "paste":
        return null;
      case "keypress":
        if (!(t.ctrlKey || t.altKey || t.metaKey) || t.ctrlKey && t.altKey) {
          if (t.char && 1 < t.char.length)
            return t.char;
          if (t.which) return String.fromCharCode(t.which);
        }
        return null;
      case "compositionend":
        return rs && t.locale !== "ko" ? null : t.data;
      default:
        return null;
    }
  }
  var _y = {
    color: !0,
    date: !0,
    datetime: !0,
    "datetime-local": !0,
    email: !0,
    month: !0,
    number: !0,
    password: !0,
    range: !0,
    search: !0,
    tel: !0,
    text: !0,
    time: !0,
    url: !0,
    week: !0
  };
  function gs(l) {
    var t = l && l.nodeName && l.nodeName.toLowerCase();
    return t === "input" ? !!_y[l.type] : t === "textarea";
  }
  function Ss(l, t, u, e) {
    Ce ? Ue ? Ue.push(e) : Ue = [e] : Ce = e, t = Di(t, "onChange"), 0 < t.length && (u = new On(
      "onChange",
      "change",
      null,
      u,
      e
    ), l.push({ event: u, listeners: t }));
  }
  var Aa = null, za = null;
  function Ay(l) {
    n0(l, 0);
  }
  function Dn(l) {
    var t = ga(l);
    if (Po(t)) return l;
  }
  function bs(l, t) {
    if (l === "change") return t;
  }
  var Ts = !1;
  if (nu) {
    var dc;
    if (nu) {
      var rc = "oninput" in document;
      if (!rc) {
        var Es = document.createElement("div");
        Es.setAttribute("oninput", "return;"), rc = typeof Es.oninput == "function";
      }
      dc = rc;
    } else dc = !1;
    Ts = dc && (!document.documentMode || 9 < document.documentMode);
  }
  function _s() {
    Aa && (Aa.detachEvent("onpropertychange", As), za = Aa = null);
  }
  function As(l) {
    if (l.propertyName === "value" && Dn(za)) {
      var t = [];
      Ss(
        t,
        za,
        l,
        uc(l)
      ), is(Ay, t);
    }
  }
  function zy(l, t, u) {
    l === "focusin" ? (_s(), Aa = t, za = u, Aa.attachEvent("onpropertychange", As)) : l === "focusout" && _s();
  }
  function Oy(l) {
    if (l === "selectionchange" || l === "keyup" || l === "keydown")
      return Dn(za);
  }
  function Ny(l, t) {
    if (l === "click") return Dn(t);
  }
  function Dy(l, t) {
    if (l === "input" || l === "change")
      return Dn(t);
  }
  function Cy(l, t) {
    return l === t && (l !== 0 || 1 / l === 1 / t) || l !== l && t !== t;
  }
  var yt = typeof Object.is == "function" ? Object.is : Cy;
  function Oa(l, t) {
    if (yt(l, t)) return !0;
    if (typeof l != "object" || l === null || typeof t != "object" || t === null)
      return !1;
    var u = Object.keys(l), e = Object.keys(t);
    if (u.length !== e.length) return !1;
    for (e = 0; e < u.length; e++) {
      var a = u[e];
      if (!Ki.call(t, a) || !yt(l[a], t[a]))
        return !1;
    }
    return !0;
  }
  function vc(l) {
    if (l = l || (typeof document < "u" ? document : void 0), typeof l > "u") return null;
    try {
      return l.activeElement || l.body;
    } catch {
      return l.body;
    }
  }
  function zs(l) {
    for (; l && l.firstChild; ) l = l.firstChild;
    return l;
  }
  function Os(l, t) {
    var u = zs(l);
    l = 0;
    for (var e; u; ) {
      if (u.nodeType === 3) {
        if (e = l + u.textContent.length, l <= t && e >= t)
          return { node: u, offset: t - l };
        l = e;
      }
      l: {
        for (; u; ) {
          if (u.nextSibling) {
            u = u.nextSibling;
            break l;
          }
          u = u.parentNode;
        }
        u = void 0;
      }
      u = zs(u);
    }
  }
  function Ns(l, t) {
    return l && t ? l === t ? !0 : l && l.nodeType === 3 ? !1 : t && t.nodeType === 3 ? Ns(l, t.parentNode) : "contains" in l ? l.contains(t) : l.compareDocumentPosition ? !!(l.compareDocumentPosition(t) & 16) : !1 : !1;
  }
  function Ds(l) {
    l = l != null && l.ownerDocument != null && l.ownerDocument.defaultView != null ? l.ownerDocument.defaultView : window;
    for (var t = vc(l.document); t instanceof l.HTMLIFrameElement; ) {
      try {
        var u = typeof t.contentWindow.location.href == "string";
      } catch {
        u = !1;
      }
      if (u) l = t.contentWindow;
      else break;
      t = vc(l.document);
    }
    return t;
  }
  function yc(l) {
    var t = l && l.nodeName && l.nodeName.toLowerCase();
    return t && (t === "input" && (l.type === "text" || l.type === "search" || l.type === "tel" || l.type === "url" || l.type === "password") || t === "textarea" || l.contentEditable === "true");
  }
  var Uy = nu && "documentMode" in document && 11 >= document.documentMode, pe = null, mc = null, Na = null, hc = !1;
  function Cs(l, t, u) {
    var e = u.window === u ? u.document : u.nodeType === 9 ? u : u.ownerDocument;
    hc || pe == null || pe !== vc(e) || (e = pe, "selectionStart" in e && yc(e) ? e = { start: e.selectionStart, end: e.selectionEnd } : (e = (e.ownerDocument && e.ownerDocument.defaultView || window).getSelection(), e = {
      anchorNode: e.anchorNode,
      anchorOffset: e.anchorOffset,
      focusNode: e.focusNode,
      focusOffset: e.focusOffset
    }), Na && Oa(Na, e) || (Na = e, e = Di(mc, "onSelect"), 0 < e.length && (t = new On(
      "onSelect",
      "select",
      null,
      t,
      u
    ), l.push({ event: t, listeners: e }), t.target = pe)));
  }
  function Pu(l, t) {
    var u = {};
    return u[l.toLowerCase()] = t.toLowerCase(), u["Webkit" + l] = "webkit" + t, u["Moz" + l] = "moz" + t, u;
  }
  var Re = {
    animationend: Pu("Animation", "AnimationEnd"),
    animationiteration: Pu("Animation", "AnimationIteration"),
    animationstart: Pu("Animation", "AnimationStart"),
    transitionrun: Pu("Transition", "TransitionRun"),
    transitionstart: Pu("Transition", "TransitionStart"),
    transitioncancel: Pu("Transition", "TransitionCancel"),
    transitionend: Pu("Transition", "TransitionEnd")
  }, gc = {}, Us = {};
  nu && (Us = document.createElement("div").style, "AnimationEvent" in window || (delete Re.animationend.animation, delete Re.animationiteration.animation, delete Re.animationstart.animation), "TransitionEvent" in window || delete Re.transitionend.transition);
  function le(l) {
    if (gc[l]) return gc[l];
    if (!Re[l]) return l;
    var t = Re[l], u;
    for (u in t)
      if (t.hasOwnProperty(u) && u in Us)
        return gc[l] = t[u];
    return l;
  }
  var Ms = le("animationend"), ps = le("animationiteration"), Rs = le("animationstart"), My = le("transitionrun"), py = le("transitionstart"), Ry = le("transitioncancel"), Hs = le("transitionend"), js = /* @__PURE__ */ new Map(), Sc = "abort auxClick beforeToggle cancel canPlay canPlayThrough click close contextMenu copy cut drag dragEnd dragEnter dragExit dragLeave dragOver dragStart drop durationChange emptied encrypted ended error fullscreenChange fullscreenError gotPointerCapture input invalid keyDown keyPress keyUp load loadedData loadedMetadata loadStart lostPointerCapture mouseDown mouseMove mouseOut mouseOver mouseUp paste pause play playing pointerCancel pointerDown pointerMove pointerOut pointerOver pointerUp progress rateChange reset resize seeked seeking stalled submit suspend timeUpdate touchCancel touchEnd touchStart volumeChange scroll toggle touchMove waiting wheel".split(
    " "
  );
  Sc.push("scrollEnd");
  function Ht(l, t) {
    js.set(l, t), ku(t, [l]);
  }
  var Hy = 0;
  function iu(l, t) {
    if (l.name != null && l.name !== "auto") return l.name;
    if (t.autoName !== null) return t.autoName;
    l = Bt.identifierPrefix;
    var u = Hy++;
    return l = "_" + l + "t_" + u.toString(32) + "_", t.autoName = l;
  }
  function Ys(l) {
    if (l == null || typeof l == "string")
      return l;
    var t = null, u = ke;
    if (u !== null)
      for (var e = 0; e < u.length; e++) {
        var a = l[u[e]];
        if (a != null) {
          if (a === "none") return "none";
          t = t == null ? a : t + (" " + a);
        }
      }
    return t ?? l.default;
  }
  function cu(l, t) {
    return l = Ys(l), t = Ys(t), t == null ? l === "auto" ? null : l : t === "auto" ? null : t;
  }
  var Cn = typeof reportError == "function" ? reportError : function(l) {
    if (typeof window == "object" && typeof window.ErrorEvent == "function") {
      var t = new window.ErrorEvent("error", {
        bubbles: !0,
        cancelable: !0,
        message: typeof l == "object" && l !== null && typeof l.message == "string" ? String(l.message) : String(l),
        error: l
      });
      if (!window.dispatchEvent(t)) return;
    } else if (typeof process == "object" && typeof process.emit == "function") {
      process.emit("uncaughtException", l);
      return;
    }
    console.error(l);
  }, zt = [], He = 0, bc = 0;
  function Un() {
    for (var l = He, t = bc = He = 0; t < l; ) {
      var u = zt[t];
      zt[t++] = null;
      var e = zt[t];
      zt[t++] = null;
      var a = zt[t];
      zt[t++] = null;
      var n = zt[t];
      if (zt[t++] = null, e !== null && a !== null) {
        var i = e.pending;
        i === null ? a.next = a : (a.next = i.next, i.next = a), e.pending = a;
      }
      n !== 0 && qs(u, a, n);
    }
  }
  function Mn(l, t, u, e) {
    zt[He++] = l, zt[He++] = t, zt[He++] = u, zt[He++] = e, bc |= e, l.lanes |= e, l = l.alternate, l !== null && (l.lanes |= e);
  }
  function Tc(l, t, u, e) {
    return Mn(l, t, u, e), pn(l);
  }
  function te(l, t) {
    return Mn(l, null, null, t), pn(l);
  }
  function qs(l, t, u) {
    l.lanes |= u;
    var e = l.alternate;
    e !== null && (e.lanes |= u);
    for (var a = !1, n = l.return; n !== null; )
      n.childLanes |= u, e = n.alternate, e !== null && (e.childLanes |= u), n.tag === 22 && (l = n.stateNode, l === null || l._visibility & 1 || (a = !0)), l = n, n = n.return;
    return l.tag === 3 ? (n = l.stateNode, a && t !== null && (a = 31 - rt(u), l = n.hiddenUpdates, e = l[a], e === null ? l[a] = [t] : e.push(t), t.lane = u | 536870912), n) : null;
  }
  function pn(l) {
    if (50 < Fa)
      throw Fa = 0, Ti = null, Error(r(185));
    for (var t = l.return; t !== null; )
      l = t, t = l.return;
    return l.tag === 3 ? l.stateNode : null;
  }
  var je = {};
  function jy(l, t, u, e) {
    this.tag = l, this.key = u, this.sibling = this.child = this.return = this.stateNode = this.type = this.elementType = null, this.index = 0, this.refCleanup = this.ref = null, this.pendingProps = t, this.dependencies = this.memoizedState = this.updateQueue = this.memoizedProps = null, this.mode = e, this.subtreeFlags = this.flags = 0, this.deletions = null, this.childLanes = this.lanes = 0, this.alternate = null;
  }
  function et(l, t, u, e) {
    return new jy(l, t, u, e);
  }
  function Ec(l) {
    return l = l.prototype, !(!l || !l.isReactComponent);
  }
  function fu(l, t) {
    var u = l.alternate;
    return u === null ? (u = et(
      l.tag,
      t,
      l.key,
      l.mode
    ), u.elementType = l.elementType, u.type = l.type, u.stateNode = l.stateNode, u.alternate = l, l.alternate = u) : (u.pendingProps = t, u.type = l.type, u.flags = 0, u.subtreeFlags = 0, u.deletions = null), u.flags = l.flags & 1206910976, u.childLanes = l.childLanes, u.lanes = l.lanes, u.child = l.child, u.memoizedProps = l.memoizedProps, u.memoizedState = l.memoizedState, u.updateQueue = l.updateQueue, t = l.dependencies, u.dependencies = t === null ? null : { lanes: t.lanes, firstContext: t.firstContext }, u.sibling = l.sibling, u.index = l.index, u.ref = l.ref, u.refCleanup = l.refCleanup, u;
  }
  function Bs(l, t) {
    l.flags &= 1206910978;
    var u = l.alternate;
    return u === null ? (l.childLanes = 0, l.lanes = t, l.child = null, l.subtreeFlags = 0, l.memoizedProps = null, l.memoizedState = null, l.updateQueue = null, l.dependencies = null, l.stateNode = null) : (l.childLanes = u.childLanes, l.lanes = u.lanes, l.child = u.child, l.subtreeFlags = 0, l.deletions = null, l.memoizedProps = u.memoizedProps, l.memoizedState = u.memoizedState, l.updateQueue = u.updateQueue, l.type = u.type, t = u.dependencies, l.dependencies = t === null ? null : {
      lanes: t.lanes,
      firstContext: t.firstContext
    }), l;
  }
  function Rn(l, t, u, e, a, n) {
    var i = 0;
    if (e = l, typeof e == "function") Ec(e) && (i = 1);
    else if (typeof e == "string")
      i = fh(
        l,
        u,
        Qt.current
      ) ? 26 : l === "html" || l === "head" || l === "body" ? 27 : 5;
    else
      l: switch (e) {
        case Rt:
          return l = et(31, u, t, a), l.elementType = Rt, l.lanes = n, l;
        case _t:
          return ue(u.children, a, n, t);
        case ot:
          i = 8, a |= 24;
          break;
        case Su:
          return l = et(12, u, t, a | 2), l.elementType = Su, l.lanes = n, l;
        case X:
          return l = et(13, u, t, a), l.elementType = X, l.lanes = n, l;
        case V:
          return l = et(19, u, t, a), l.elementType = V, l.lanes = n, l;
        case tu:
        case s:
          return l = a | 32, l = et(30, u, t, l), l.elementType = s, l.lanes = n, l.stateNode = {
            autoName: null,
            paired: null,
            clones: null,
            ref: null
          }, l;
        default:
          if (typeof e == "object" && e !== null)
            switch (e.$$typeof) {
              case ql:
                i = 10;
                break l;
              case Fu:
                i = 9;
                break l;
              case C:
                i = 11;
                break l;
              case hl:
                i = 14;
                break l;
              case sl:
                i = 16, e = null;
                break l;
            }
          i = 29, u = Error(
            r(130, l === null ? "null" : typeof l, "")
          ), e = null;
      }
    return t = et(i, u, t, a), t.elementType = l, t.type = e, t.lanes = n, t;
  }
  function ue(l, t, u, e) {
    return l = et(7, l, e, t), l.lanes = u, l;
  }
  function _c(l, t, u) {
    return l = et(6, l, null, t), l.lanes = u, l;
  }
  function xs(l) {
    var t = et(18, null, null, 0);
    return t.stateNode = l, t;
  }
  function Ac(l, t, u) {
    return t = et(
      4,
      l.children !== null ? l.children : [],
      l.key,
      t
    ), t.lanes = u, t.stateNode = {
      containerInfo: l.containerInfo,
      pendingChildren: null,
      implementation: l.implementation
    }, t;
  }
  var Gs = /* @__PURE__ */ new WeakMap();
  function Ot(l, t) {
    if (typeof l == "object" && l !== null) {
      var u = Gs.get(l);
      return u !== void 0 ? u : (t = {
        value: l,
        source: t,
        stack: Ho(t)
      }, Gs.set(l, t), t);
    }
    return {
      value: l,
      source: t,
      stack: Ho(t)
    };
  }
  var Ye = [], qe = 0, Hn = null, Da = 0, Nt = [], Dt = 0, zu = null, Lt = 1, Zt = "";
  function ou(l, t) {
    Ye[qe++] = Da, Ye[qe++] = Hn, Hn = l, Da = t;
  }
  function Xs(l, t, u) {
    Nt[Dt++] = Lt, Nt[Dt++] = Zt, Nt[Dt++] = zu, zu = l;
    var e = Lt;
    l = Zt;
    var a = 32 - rt(e) - 1;
    e &= ~(1 << a), u += 1;
    var n = 32 - rt(t) + a;
    if (30 < n) {
      var i = a - a % 5;
      n = (e & (1 << i) - 1).toString(32), e >>= i, a -= i, Lt = 1 << 32 - rt(t) + a | u << a | e, Zt = n + l;
    } else
      Lt = 1 << n | u << a | e, Zt = l;
  }
  function jn(l) {
    l.return !== null && (ou(l, 1), Xs(l, 1, 0));
  }
  function zc(l) {
    for (; l === Hn; )
      Hn = Ye[--qe], Ye[qe] = null, Da = Ye[--qe], Ye[qe] = null;
    for (; l === zu; )
      zu = Nt[--Dt], Nt[Dt] = null, Zt = Nt[--Dt], Nt[Dt] = null, Lt = Nt[--Dt], Nt[Dt] = null;
  }
  function Qs(l, t) {
    Nt[Dt++] = Lt, Nt[Dt++] = Zt, Nt[Dt++] = zu, Lt = t.id, Zt = t.overflow, zu = l;
  }
  var xl = null, bl = null, $ = !1, Ou = null, Ct = !1, Oc = Error(r(519));
  function Nu(l) {
    var t = Error(
      r(
        418,
        1 < arguments.length && arguments[1] !== void 0 && arguments[1] ? "text" : "HTML",
        ""
      )
    );
    throw Ca(Ot(t, l)), Oc;
  }
  function Vs(l) {
    var t = l.stateNode, u = l.type, e = l.memoizedProps;
    switch (t[Vl] = l, t[ut] = e, u) {
      case "dialog":
        k("cancel", t), k("close", t);
        break;
      case "iframe":
      case "object":
      case "embed":
        k("load", t);
        break;
      case "video":
      case "audio":
        for (u = 0; u < Wa.length; u++)
          k(Wa[u], t);
        break;
      case "source":
        k("error", t);
        break;
      case "img":
      case "image":
      case "link":
        k("error", t), k("load", t);
        break;
      case "details":
        k("toggle", t);
        break;
      case "input":
        k("invalid", t), ls(
          t,
          e.value,
          e.defaultValue,
          e.checked,
          e.defaultChecked,
          e.type,
          e.name,
          !0
        );
        break;
      case "select":
        k("invalid", t);
        break;
      case "textarea":
        k("invalid", t), us(t, e.value, e.defaultValue, e.children);
    }
    u = e.children, typeof u != "string" && typeof u != "number" && typeof u != "bigint" || t.textContent === "" + u || e.suppressHydrationWarning === !0 || o0(t.textContent, u) ? (e.popover != null && (k("beforetoggle", t), k("toggle", t)), e.onScroll != null && k("scroll", t), e.onScrollEnd != null && k("scrollend", t), e.onClick != null && (t.onclick = Vt), t = !0) : t = !1, t || Nu(l, !0);
  }
  function Yn(l) {
    for (xl = l.return; xl; )
      switch (xl.tag) {
        case 5:
        case 31:
        case 13:
          Ct = !1;
          return;
        case 27:
        case 3:
          Ct = !0;
          return;
        default:
          xl = xl.return;
      }
  }
  function Be(l) {
    if (l !== xl) return !1;
    if (!$) return Yn(l), $ = !0, !1;
    var t = l.tag, u;
    if ((u = t !== 3 && t !== 27) && ((u = t === 5) && (u = l.type, u = !(u !== "form" && u !== "button") || uo(l.type, l.memoizedProps)), u = !u), u && bl && Nu(l), Yn(l), t === 13) {
      if (l = l.memoizedState, l = l !== null ? l.dehydrated : null, !l) throw Error(r(317));
      bl = C0(l);
    } else if (t === 31) {
      if (l = l.memoizedState, l = l !== null ? l.dehydrated : null, !l) throw Error(r(317));
      bl = C0(l);
    } else
      t === 27 ? (t = bl, Vu(l.type) ? (l = ro, ro = null, bl = l) : bl = t) : bl = xl ? Mt(l.stateNode.nextSibling) : null;
    return !0;
  }
  function ee() {
    bl = xl = null, $ = !1;
  }
  function Nc() {
    var l = Ou;
    return l !== null && (it === null ? it = l : it.push.apply(
      it,
      l
    ), Ou = null), l;
  }
  function Ca(l) {
    Ou === null ? Ou = [l] : Ou.push(l);
  }
  var Dc = Xt(null), ae = null, su = null;
  function Du(l, t, u) {
    Sl(Dc, t._currentValue), t._currentValue = u;
  }
  function du(l) {
    l._currentValue = Dc.current, Ql(Dc);
  }
  function qn(l, t, u) {
    for (; l !== null; ) {
      var e = l.alternate;
      if ((l.childLanes & t) !== t ? (l.childLanes |= t, e !== null && (e.childLanes |= t)) : e !== null && (e.childLanes & t) !== t && (e.childLanes |= t), l === u) break;
      l = l.return;
    }
  }
  function Cc(l, t, u, e) {
    var a = l.child;
    for (a !== null && (a.return = l); a !== null; ) {
      var n = a.dependencies;
      if (n !== null) {
        var i = a.child;
        n = n.firstContext;
        l: for (; n !== null; ) {
          var c = n;
          n = a;
          for (var f = 0; f < t.length; f++)
            if (c.context === t[f]) {
              n.lanes |= u, c = n.alternate, c !== null && (c.lanes |= u), qn(
                n.return,
                u,
                l
              ), e || (i = null);
              break l;
            }
          n = c.next;
        }
      } else if (a.tag === 18) {
        if (i = a.return, i === null) throw Error(r(341));
        i.lanes |= u, n = i.alternate, n !== null && (n.lanes |= u), qn(i, u, l), i = null;
      } else
        a.tag === 13 && a.memoizedState !== null && a.memoizedState.dehydrated === null ? (a.lanes |= u, i = a.alternate, i !== null && (i.lanes |= u), qn(
          a.return,
          u,
          l
        ), i = a.child, i = i !== null ? i.sibling : null) : i = a.child;
      if (i !== null) i.return = a;
      else
        for (i = a; i !== null; ) {
          if (i === l) {
            i = null;
            break;
          }
          if (a = i.sibling, a !== null) {
            a.return = i.return, i = a;
            break;
          }
          i = i.return;
        }
      a = i;
    }
  }
  function ne(l, t, u, e) {
    l = null;
    for (var a = t, n = !1; a !== null; ) {
      if (!n) {
        if ((a.flags & 524288) !== 0) n = !0;
        else if ((a.flags & 262144) !== 0) break;
      }
      if (a.tag === 10) {
        var i = a.alternate;
        if (i === null) throw Error(r(387));
        if (i = i.memoizedProps, i !== null) {
          var c = a.type;
          yt(a.pendingProps.value, i.value) || (l !== null ? l.push(c) : l = [c]);
        }
      } else if (a === on.current) {
        if (i = a.alternate, i === null) throw Error(r(387));
        i.memoizedState.memoizedState !== a.memoizedState.memoizedState && (l !== null ? l.push(fa) : l = [fa]);
      }
      a = a.return;
    }
    return l !== null && Cc(
      t,
      l,
      u,
      e
    ), t.flags |= 262144, l !== null;
  }
  function Bn(l) {
    for (l = l.firstContext; l !== null; ) {
      if (!yt(
        l.context._currentValue,
        l.memoizedValue
      ))
        return !0;
      l = l.next;
    }
    return !1;
  }
  function ie(l) {
    ae = l, su = null, l = l.dependencies, l !== null && (l.firstContext = null);
  }
  function Ll(l) {
    return Ls(ae, l);
  }
  function xn(l, t) {
    return ae === null && ie(l), Ls(l, t);
  }
  function Ls(l, t) {
    var u = t._currentValue;
    if (t = { context: t, memoizedValue: u, next: null }, su === null) {
      if (l === null) throw Error(r(308));
      su = t, l.dependencies = { lanes: 0, firstContext: t }, l.flags |= 524288;
    } else su = su.next = t;
    return u;
  }
  var Yy = typeof AbortController < "u" ? AbortController : function() {
    var l = [], t = this.signal = {
      aborted: !1,
      addEventListener: function(u, e) {
        l.push(e);
      }
    };
    this.abort = function() {
      t.aborted = !0, l.forEach(function(u) {
        return u();
      });
    };
  }, qy = _.unstable_scheduleCallback, By = _.unstable_NormalPriority, Ml = {
    $$typeof: ql,
    Consumer: null,
    Provider: null,
    _currentValue: null,
    _currentValue2: null,
    _threadCount: 0
  };
  function Uc() {
    return {
      controller: new Yy(),
      data: /* @__PURE__ */ new Map(),
      refCount: 0
    };
  }
  function Ua(l) {
    l.refCount--, l.refCount === 0 && qy(By, function() {
      l.controller.abort();
    });
  }
  function Zs(l, t) {
    if ((l.pendingLanes & 4194048) !== 0) {
      var u = l.transitionTypes;
      for (u === null && (u = l.transitionTypes = []), l = 0; l < t.length; l++) {
        var e = t[l];
        u.indexOf(e) === -1 && u.push(e);
      }
    }
  }
  var Ma = null;
  function xy(l) {
    var t = l.transitionTypes;
    return l.transitionTypes = null, t;
  }
  var pa = null, Mc = 0, ce = 0, xe = null;
  function Gy(l, t) {
    if (pa === null) {
      var u = pa = [];
      Mc = 0, ce = wf(), xe = {
        status: "pending",
        value: void 0,
        then: function(e) {
          u.push(e);
        }
      };
    }
    return Mc++, t.then(Ks, Ks), t;
  }
  function Ks() {
    if (--Mc === 0 && (Ma = null, pa !== null)) {
      xe !== null && (xe.status = "fulfilled");
      var l = pa;
      pa = null, ce = 0, xe = null;
      for (var t = 0; t < l.length; t++) (0, l[t])();
    }
  }
  function Xy(l, t) {
    var u = [], e = {
      status: "pending",
      value: null,
      reason: null,
      then: function(a) {
        u.push(a);
      }
    };
    return l.then(
      function() {
        e.status = "fulfilled", e.value = t;
        for (var a = 0; a < u.length; a++) (0, u[a])(t);
      },
      function(a) {
        for (e.status = "rejected", e.reason = a, a = 0; a < u.length; a++)
          (0, u[a])(void 0);
      }
    ), e;
  }
  var Js = R.S;
  R.S = function(l, t) {
    if (xr = st(), typeof t == "object" && t !== null && typeof t.then == "function" && Gy(l, t), Ma !== null)
      for (var u = ua; u !== null; )
        Zs(u, Ma), u = u.next;
    if (u = l.types, u !== null) {
      for (var e = ua; e !== null; )
        Zs(e, u), e = e.next;
      if (ce !== 0) {
        e = Ma, e === null && (e = Ma = []);
        for (var a = 0; a < u.length; a++) {
          var n = u[a];
          e.indexOf(n) === -1 && e.push(n);
        }
      }
    }
    Js !== null && Js(l, t);
  };
  var fe = Xt(null);
  function pc() {
    var l = fe.current;
    return l !== null ? l : gl.pooledCache;
  }
  function Gn(l, t) {
    t === null ? Sl(fe, fe.current) : Sl(fe, t.pool);
  }
  function ws() {
    var l = pc();
    return l === null ? null : { parent: Ml._currentValue, pool: l };
  }
  var Ge = Error(r(460)), Rc = Error(r(474)), Xn = Error(r(542)), Qn = { then: function() {
  } };
  function Fs(l) {
    return l = l.status, l === "fulfilled" || l === "rejected";
  }
  function $s(l, t, u) {
    switch (u = l[u], u === void 0 ? l.push(t) : u !== t && (t.then(Vt, Vt), t = u), t.status) {
      case "fulfilled":
        return t.value;
      case "rejected":
        throw l = t.reason, Is(l), l === void 0 && !("reason" in t) ? Error(r(600)) : l;
      default:
        if (typeof t.status == "string") t.then(Vt, Vt);
        else {
          if (l = gl, l !== null && 100 < l.shellSuspendCounter)
            throw Error(r(482));
          l = t, l.status = "pending", l.then(
            function(e) {
              if (t.status === "pending") {
                var a = t;
                a.status = "fulfilled", a.value = e;
              }
            },
            function(e) {
              if (t.status === "pending") {
                var a = t;
                a.status = "rejected", a.reason = e;
              }
            }
          );
        }
        switch (t.status) {
          case "fulfilled":
            return t.value;
          case "rejected":
            throw l = t.reason, Is(l), l;
        }
        throw se = t, Ge;
    }
  }
  function oe(l) {
    try {
      var t = l._init;
      return t(l._payload);
    } catch (u) {
      throw u !== null && typeof u == "object" && typeof u.then == "function" ? (se = u, Ge) : u;
    }
  }
  var se = null;
  function Ws() {
    if (se === null) throw Error(r(459));
    var l = se;
    return se = null, l;
  }
  function Is(l) {
    if (l === Ge || l === Xn)
      throw Error(r(483));
  }
  var Xe = null, Ra = 0;
  function Vn(l) {
    var t = Ra;
    return Ra += 1, Xe === null && (Xe = []), $s(Xe, l, t);
  }
  function Cu(l, t) {
    t = t.props.ref, l.ref = t !== void 0 ? t : null;
  }
  function Ln(l, t) {
    throw t.$$typeof === cl ? Error(r(525)) : (l = Object.prototype.toString.call(t), Error(
      r(
        31,
        l === "[object Object]" ? "object with keys {" + Object.keys(t).join(", ") + "}" : l
      )
    ));
  }
  function ks(l) {
    function t(v, o) {
      if (l) {
        var m = v.deletions;
        m === null ? (v.deletions = [o], v.flags |= 16) : m.push(o);
      }
    }
    function u(v, o) {
      if (!l) return null;
      for (; o !== null; )
        t(v, o), o = o.sibling;
      return null;
    }
    function e(v) {
      for (var o = /* @__PURE__ */ new Map(); v !== null; )
        v.key === null ? o.set(v.index, v) : o.set(v.key, v), v = v.sibling;
      return o;
    }
    function a(v, o) {
      return v = fu(v, o), v.index = 0, v.sibling = null, v;
    }
    function n(v, o, m) {
      return v.index = m, l ? (m = v.alternate, m !== null ? (m = m.index, m < o ? (v.flags |= 2, o) : m) : (v.flags |= 134217730, o)) : (v.flags |= 1048576, o);
    }
    function i(v) {
      return l && v.alternate === null && (v.flags |= 134217730), v;
    }
    function c(v, o, m, T) {
      return o === null || o.tag !== 6 ? (o = _c(m, v.mode, T), o.return = v, o) : (o = a(o, m), o.return = v, o);
    }
    function f(v, o, m, T) {
      var U = m.type;
      return U === _t ? (v = S(
        v,
        o,
        m.props.children,
        T,
        m.key
      ), Cu(v, m), v) : o !== null && (o.elementType === U || typeof U == "object" && U !== null && U.$$typeof === sl && oe(U) === o.type) ? (o = a(o, m.props), Cu(o, m), o.return = v, o) : (o = Rn(
        m.type,
        m.key,
        m.props,
        null,
        v.mode,
        T
      ), Cu(o, m), o.return = v, o);
    }
    function y(v, o, m, T) {
      return o === null || o.tag !== 4 || o.stateNode.containerInfo !== m.containerInfo || o.stateNode.implementation !== m.implementation ? (o = Ac(m, v.mode, T), o.return = v, o) : (o = a(o, m.children || []), o.return = v, o);
    }
    function S(v, o, m, T, U) {
      return o === null || o.tag !== 7 ? (o = ue(
        m,
        v.mode,
        T,
        U
      ), o.return = v, o) : (o = a(o, m), o.return = v, o);
    }
    function E(v, o, m) {
      if (typeof o == "string" && o !== "" || typeof o == "number" || typeof o == "bigint")
        return o = _c(
          "" + o,
          v.mode,
          m
        ), o.return = v, o;
      if (typeof o == "object" && o !== null) {
        switch (o.$$typeof) {
          case Gt:
            return m = Rn(
              o.type,
              o.key,
              o.props,
              null,
              v.mode,
              m
            ), Cu(m, o), m.return = v, m;
          case Et:
            return o = Ac(
              o,
              v.mode,
              m
            ), o.return = v, o;
          case sl:
            return o = oe(o), E(v, o, m);
        }
        if (fl(o) || q(o))
          return o = ue(
            o,
            v.mode,
            m,
            null
          ), o.return = v, o;
        if (typeof o.then == "function")
          return E(v, Vn(o), m);
        if (o.$$typeof === ql)
          return E(
            v,
            xn(v, o),
            m
          );
        Ln(v, o);
      }
      return null;
    }
    function d(v, o, m, T) {
      var U = o !== null ? o.key : null;
      if (typeof m == "string" && m !== "" || typeof m == "number" || typeof m == "bigint")
        return U !== null ? null : c(v, o, "" + m, T);
      if (typeof m == "object" && m !== null) {
        switch (m.$$typeof) {
          case Gt:
            return m.key === U ? f(v, o, m, T) : null;
          case Et:
            return m.key === U ? y(v, o, m, T) : null;
          case sl:
            return m = oe(m), d(v, o, m, T);
        }
        if (fl(m) || q(m))
          return U !== null ? null : S(v, o, m, T, null);
        if (typeof m.then == "function")
          return d(
            v,
            o,
            Vn(m),
            T
          );
        if (m.$$typeof === ql)
          return d(
            v,
            o,
            xn(v, m),
            T
          );
        Ln(v, m);
      }
      return null;
    }
    function h(v, o, m, T, U) {
      if (typeof T == "string" && T !== "" || typeof T == "number" || typeof T == "bigint")
        return v = v.get(m) || null, c(o, v, "" + T, U);
      if (typeof T == "object" && T !== null) {
        switch (T.$$typeof) {
          case Gt:
            return v = v.get(
              T.key === null ? m : T.key
            ) || null, f(o, v, T, U);
          case Et:
            return v = v.get(
              T.key === null ? m : T.key
            ) || null, y(o, v, T, U);
          case sl:
            return T = oe(T), h(
              v,
              o,
              m,
              T,
              U
            );
        }
        if (fl(T) || q(T))
          return v = v.get(m) || null, S(o, v, T, U, null);
        if (typeof T.then == "function")
          return h(
            v,
            o,
            m,
            Vn(T),
            U
          );
        if (T.$$typeof === ql)
          return h(
            v,
            o,
            m,
            xn(o, T),
            U
          );
        Ln(o, T);
      }
      return null;
    }
    function N(v, o, m, T) {
      for (var U = null, ll = null, H = o, G = o = 0, Hl = null; H !== null && G < m.length; G++) {
        H.index > G ? (Hl = H, H = null) : Hl = H.sibling;
        var ul = d(
          v,
          H,
          m[G],
          T
        );
        if (ul === null) {
          H === null && (H = Hl);
          break;
        }
        l && H && ul.alternate === null && t(v, H), o = n(ul, o, G), ll === null ? U = ul : ll.sibling = ul, ll = ul, H = Hl;
      }
      if (G === m.length)
        return u(v, H), $ && ou(v, G), U;
      if (H === null) {
        for (; G < m.length; G++)
          H = E(v, m[G], T), H !== null && (o = n(
            H,
            o,
            G
          ), ll === null ? U = H : ll.sibling = H, ll = H);
        return $ && ou(v, G), U;
      }
      for (H = e(H); G < m.length; G++)
        Hl = h(
          H,
          v,
          G,
          m[G],
          T
        ), Hl !== null && (l && (ul = Hl.alternate, ul !== null && H.delete(ul.key === null ? G : ul.key)), o = n(
          Hl,
          o,
          G
        ), ll === null ? U = Hl : ll.sibling = Hl, ll = Hl);
      return l && H.forEach(function(wu) {
        return t(v, wu);
      }), $ && ou(v, G), U;
    }
    function M(v, o, m, T) {
      if (m == null) throw Error(r(151));
      for (var U = null, ll = null, H = o, G = o = 0, Hl = null, ul = m.next(); H !== null && !ul.done; G++, ul = m.next()) {
        H.index > G ? (Hl = H, H = null) : Hl = H.sibling;
        var wu = d(v, H, ul.value, T);
        if (wu === null) {
          H === null && (H = Hl);
          break;
        }
        l && H && wu.alternate === null && t(v, H), o = n(wu, o, G), ll === null ? U = wu : ll.sibling = wu, ll = wu, H = Hl;
      }
      if (ul.done)
        return u(v, H), $ && ou(v, G), U;
      if (H === null) {
        for (; !ul.done; G++, ul = m.next())
          ul = E(v, ul.value, T), ul !== null && (o = n(ul, o, G), ll === null ? U = ul : ll.sibling = ul, ll = ul);
        return $ && ou(v, G), U;
      }
      for (H = e(H); !ul.done; G++, ul = m.next())
        ul = h(H, v, G, ul.value, T), ul !== null && (l && (Hl = ul.alternate, Hl !== null && H.delete(
          Hl.key === null ? G : Hl.key
        )), o = n(ul, o, G), ll === null ? U = ul : ll.sibling = ul, ll = ul);
      return l && H.forEach(function(Th) {
        return t(v, Th);
      }), $ && ou(v, G), U;
    }
    function J(v, o, m, T) {
      if (typeof m == "object" && m !== null && m.type === _t && m.key === null && m.props.ref === void 0 && (m = m.props.children), typeof m == "object" && m !== null) {
        switch (m.$$typeof) {
          case Gt:
            l: {
              for (var U = m.key; o !== null; ) {
                if (o.key === U) {
                  if (U = m.type, U === _t) {
                    if (o.tag === 7) {
                      u(
                        v,
                        o.sibling
                      ), T = a(
                        o,
                        m.props.children
                      ), Cu(T, m), T.return = v, v = T;
                      break l;
                    }
                  } else if (o.elementType === U || typeof U == "object" && U !== null && U.$$typeof === sl && oe(U) === o.type) {
                    u(
                      v,
                      o.sibling
                    ), T = a(o, m.props), Cu(T, m), T.return = v, v = T;
                    break l;
                  }
                  u(v, o);
                  break;
                } else t(v, o);
                o = o.sibling;
              }
              m.type === _t ? (T = ue(
                m.props.children,
                v.mode,
                T,
                m.key
              ), Cu(T, m), T.return = v, v = T) : (T = Rn(
                m.type,
                m.key,
                m.props,
                null,
                v.mode,
                T
              ), Cu(T, m), T.return = v, v = T);
            }
            return i(v);
          case Et:
            l: {
              for (U = m.key; o !== null; ) {
                if (o.key === U)
                  if (o.tag === 4 && o.stateNode.containerInfo === m.containerInfo && o.stateNode.implementation === m.implementation) {
                    u(
                      v,
                      o.sibling
                    ), T = a(o, m.children || []), T.return = v, v = T;
                    break l;
                  } else {
                    u(v, o);
                    break;
                  }
                else t(v, o);
                o = o.sibling;
              }
              T = Ac(m, v.mode, T), T.return = v, v = T;
            }
            return i(v);
          case sl:
            return m = oe(m), J(
              v,
              o,
              m,
              T
            );
        }
        if (fl(m))
          return N(
            v,
            o,
            m,
            T
          );
        if (q(m)) {
          if (U = q(m), typeof U != "function") throw Error(r(150));
          return m = U.call(m), M(
            v,
            o,
            m,
            T
          );
        }
        if (typeof m.then == "function")
          return J(
            v,
            o,
            Vn(m),
            T
          );
        if (m.$$typeof === ql)
          return J(
            v,
            o,
            xn(v, m),
            T
          );
        Ln(v, m);
      }
      return typeof m == "string" && m !== "" || typeof m == "number" || typeof m == "bigint" ? (m = "" + m, o !== null && o.tag === 6 ? (u(v, o.sibling), T = a(o, m), T.return = v, v = T) : (u(v, o), T = _c(m, v.mode, T), T.return = v, v = T), i(v)) : u(v, o);
    }
    return function(v, o, m, T) {
      try {
        Ra = 0;
        var U = J(
          v,
          o,
          m,
          T
        );
        return Xe = null, U;
      } catch (H) {
        if (H === Ge || H === Xn) throw H;
        var ll = et(29, H, null, v.mode);
        return ll.lanes = T, ll.return = v, ll;
      } finally {
      }
    };
  }
  var de = ks(!0), Ps = ks(!1), Uu = !1;
  function Hc(l) {
    l.updateQueue = {
      baseState: l.memoizedState,
      firstBaseUpdate: null,
      lastBaseUpdate: null,
      shared: { pending: null, lanes: 0, hiddenCallbacks: null },
      callbacks: null
    };
  }
  function jc(l, t) {
    l = l.updateQueue, t.updateQueue === l && (t.updateQueue = {
      baseState: l.baseState,
      firstBaseUpdate: l.firstBaseUpdate,
      lastBaseUpdate: l.lastBaseUpdate,
      shared: l.shared,
      callbacks: null
    });
  }
  function Mu(l) {
    return { lane: l, tag: 0, payload: null, callback: null, next: null };
  }
  function pu(l, t, u) {
    var e = l.updateQueue;
    if (e === null) return null;
    if (e = e.shared, (ol & 2) !== 0) {
      var a = e.pending;
      return a === null ? t.next = t : (t.next = a.next, a.next = t), e.pending = t, t = pn(l), qs(l, null, u), t;
    }
    return Mn(l, e, t, u), pn(l);
  }
  function Ha(l, t, u) {
    if (t = t.updateQueue, t !== null && (t = t.shared, (u & 4194048) !== 0)) {
      var e = t.lanes;
      e &= l.pendingLanes, u |= e, t.lanes = u, Xo(l, u);
    }
  }
  function Yc(l, t) {
    var u = l.updateQueue, e = l.alternate;
    if (e !== null && (e = e.updateQueue, u === e)) {
      var a = null, n = null;
      if (u = u.firstBaseUpdate, u !== null) {
        do {
          var i = {
            lane: u.lane,
            tag: u.tag,
            payload: u.payload,
            callback: null,
            next: null
          };
          n === null ? a = n = i : n = n.next = i, u = u.next;
        } while (u !== null);
        n === null ? a = n = t : n = n.next = t;
      } else a = n = t;
      u = {
        baseState: e.baseState,
        firstBaseUpdate: a,
        lastBaseUpdate: n,
        shared: e.shared,
        callbacks: e.callbacks
      }, l.updateQueue = u;
      return;
    }
    l = u.lastBaseUpdate, l === null ? u.firstBaseUpdate = t : l.next = t, u.lastBaseUpdate = t;
  }
  var qc = !1;
  function ja() {
    if (qc) {
      var l = xe;
      if (l !== null) throw l;
    }
  }
  function Ya(l, t, u, e) {
    qc = !1;
    var a = l.updateQueue;
    Uu = !1;
    var n = a.firstBaseUpdate, i = a.lastBaseUpdate, c = a.shared.pending;
    if (c !== null) {
      a.shared.pending = null;
      var f = c, y = f.next;
      f.next = null, i === null ? n = y : i.next = y, i = f;
      var S = l.alternate;
      S !== null && (S = S.updateQueue, c = S.lastBaseUpdate, c !== i && (c === null ? S.firstBaseUpdate = y : c.next = y, S.lastBaseUpdate = f));
    }
    if (n !== null) {
      var E = a.baseState;
      i = 0, S = y = f = null, c = n;
      do {
        var d = c.lane & -536870913, h = d !== c.lane;
        if (h ? (P & d) === d : (e & d) === d) {
          d !== 0 && d === ce && (qc = !0), S !== null && (S = S.next = {
            lane: 0,
            tag: c.tag,
            payload: c.payload,
            callback: null,
            next: null
          });
          l: {
            var N = l, M = c;
            d = t;
            var J = u;
            switch (M.tag) {
              case 1:
                if (N = M.payload, typeof N == "function") {
                  E = N.call(J, E, d);
                  break l;
                }
                E = N;
                break l;
              case 3:
                N.flags = N.flags & -65537 | 128;
              case 0:
                if (N = M.payload, d = typeof N == "function" ? N.call(J, E, d) : N, d == null) break l;
                E = W({}, E, d);
                break l;
              case 2:
                Uu = !0;
            }
          }
          d = c.callback, d !== null && (l.flags |= 64, h && (l.flags |= 8192), h = a.callbacks, h === null ? a.callbacks = [d] : h.push(d));
        } else
          h = {
            lane: d,
            tag: c.tag,
            payload: c.payload,
            callback: c.callback,
            next: null
          }, S === null ? (y = S = h, f = E) : S = S.next = h, i |= d;
        if (c = c.next, c === null) {
          if (c = a.shared.pending, c === null)
            break;
          h = c, c = h.next, h.next = null, a.lastBaseUpdate = h, a.shared.pending = null;
        }
      } while (!0);
      S === null && (f = E), a.baseState = f, a.firstBaseUpdate = y, a.lastBaseUpdate = S, n === null && (a.shared.lanes = 0), xu |= i, l.lanes = i, l.memoizedState = E;
    }
  }
  function ld(l, t) {
    if (typeof l != "function")
      throw Error(r(191, l));
    l.call(t);
  }
  function td(l, t) {
    var u = l.callbacks;
    if (u !== null)
      for (l.callbacks = null, l = 0; l < u.length; l++)
        ld(u[l], t);
  }
  var Ru = Xt(null), Zn = Xt(0);
  function ud(l, t) {
    l = hu, Sl(Zn, l), Sl(Ru, t), hu = l | t.baseLanes;
  }
  function Bc() {
    Sl(Zn, hu), Sl(Ru, Ru.current);
  }
  function xc() {
    hu = Zn.current, Ql(Ru), Ql(Zn);
  }
  var Zl = Xt(null), Wl = null;
  function Hu(l) {
    var t = l.alternate;
    Sl(Kl, Kl.current & 1), Sl(Zl, l), Wl === null && (t === null || Ru.current !== null || t.memoizedState !== null) && (Wl = l);
  }
  function Gc(l) {
    Sl(Kl, Kl.current), Sl(Zl, l), Wl === null && (Wl = l);
  }
  function ed(l) {
    l.tag === 22 ? (Sl(Kl, Kl.current), Sl(Zl, l), Wl === null && (Wl = l)) : ju();
  }
  function ju() {
    Sl(Kl, Kl.current), Sl(Zl, Zl.current);
  }
  function mt(l) {
    Ql(Zl), Wl === l && (Wl = null), Ql(Kl);
  }
  var Kl = Xt(0);
  function qa(l, t) {
    Sl(Zl, Zl.current), Sl(Kl, t);
  }
  function Xc(l) {
    Ql(Kl), Ql(Zl), Wl === l && (Wl = null);
  }
  function Kn(l) {
    for (var t = l; t !== null; ) {
      if (t.tag === 13) {
        var u = t.memoizedState;
        if (u !== null && (u = u.dehydrated, u === null || oo(u) || so(u)))
          return t;
      } else if (t.tag === 19 && t.memoizedProps.revealOrder !== "independent") {
        if ((t.flags & 128) !== 0) return t;
      } else if (t.child !== null) {
        t.child.return = t, t = t.child;
        continue;
      }
      if (t === l) break;
      for (; t.sibling === null; ) {
        if (t.return === null || t.return === l) return null;
        t = t.return;
      }
      t.sibling.return = t.return, t = t.sibling;
    }
    return null;
  }
  var ru = 0, K = null, ml = null, pl = null, Jn = !1, Qe = !1, re = !1, wn = 0, Ba = 0, Ve = null, Qy = 0;
  function Nl() {
    throw Error(r(321));
  }
  function Qc(l, t) {
    if (t === null) return !1;
    for (var u = 0; u < t.length && u < l.length; u++)
      if (!yt(l[u], t[u])) return !1;
    return !0;
  }
  function Vc(l, t, u, e, a, n) {
    return ru = n, K = t, t.memoizedState = null, t.updateQueue = null, t.lanes = 0, R.H = l === null || l.memoizedState === null ? Xd : Qd, re = !1, n = u(e, a), re = !1, Qe && (n = nd(
      t,
      u,
      e,
      a
    )), ad(l), n;
  }
  function ad(l) {
    R.H = li;
    var t = ml !== null && ml.next !== null;
    if (ru = 0, pl = ml = K = null, Jn = !1, Ba = 0, Ve = null, t) throw Error(r(300));
    l === null || Rl || (l = l.dependencies, l !== null && Bn(l) && (Rl = !0));
  }
  function nd(l, t, u, e) {
    K = l;
    var a = 0;
    do {
      if (Qe && (Ve = null), Ba = 0, Qe = !1, 25 <= a) throw Error(r(301));
      if (a += 1, pl = ml = null, l.updateQueue != null) {
        var n = l.updateQueue;
        n.lastEffect = null, n.events = null, n.stores = null, n.memoCache != null && (n.memoCache.index = 0);
      }
      R.H = $y, n = t(u, e);
    } while (Qe);
    return n;
  }
  function Vy() {
    var l = R.H, t = l.useState()[0];
    return t = typeof t.then == "function" ? xa(t) : t, l = l.useState()[0], (ml !== null ? ml.memoizedState : null) !== l && (K.flags |= 1024), t;
  }
  function Lc() {
    var l = wn !== 0;
    return wn = 0, l;
  }
  function Zc(l, t, u) {
    t.updateQueue = l.updateQueue, t.flags &= -2053, l.lanes &= ~u;
  }
  function Kc(l) {
    if (Jn) {
      for (l = l.memoizedState; l !== null; ) {
        var t = l.queue;
        t !== null && (t.pending = null), l = l.next;
      }
      Jn = !1;
    }
    ru = 0, pl = ml = K = null, Qe = !1, Ba = wn = 0, Ve = null;
  }
  function Pl() {
    var l = {
      memoizedState: null,
      baseState: null,
      baseQueue: null,
      queue: null,
      next: null
    };
    return pl === null ? K.memoizedState = pl = l : pl = pl.next = l, pl;
  }
  function Cl() {
    if (ml === null) {
      var l = K.alternate;
      l = l !== null ? l.memoizedState : null;
    } else l = ml.next;
    var t = pl === null ? K.memoizedState : pl.next;
    if (t !== null)
      pl = t, ml = l;
    else {
      if (l === null)
        throw K.alternate === null ? Error(r(467)) : Error(r(310));
      ml = l, l = {
        memoizedState: ml.memoizedState,
        baseState: ml.baseState,
        baseQueue: ml.baseQueue,
        queue: ml.queue,
        next: null
      }, pl === null ? K.memoizedState = pl = l : pl = pl.next = l;
    }
    return pl;
  }
  function Fn() {
    return { lastEffect: null, events: null, stores: null, memoCache: null };
  }
  function xa(l) {
    var t = Ba;
    return Ba += 1, Ve === null && (Ve = []), l = $s(Ve, l, t), t = K, (pl === null ? t.memoizedState : pl.next) === null && (t = t.alternate, R.H = t === null || t.memoizedState === null ? Xd : Qd), l;
  }
  function $n(l) {
    if (l !== null && typeof l == "object") {
      if (typeof l.then == "function") return xa(l);
      if (l.$$typeof === A) return;
      if (l.$$typeof === ql) return Ll(l);
    }
    throw Error(r(438, String(l)));
  }
  function Jc(l) {
    var t = null, u = K.updateQueue;
    if (u !== null && (t = u.memoCache), t == null) {
      var e = K.alternate;
      e !== null && (e = e.updateQueue, e !== null && (e = e.memoCache, e != null && (t = {
        data: e.data.map(function(a) {
          return a.slice();
        }),
        index: 0
      })));
    }
    if (t == null && (t = { data: [], index: 0 }), u === null && (u = Fn(), K.updateQueue = u), u.memoCache = t, u = t.data[t.index], u === void 0)
      for (u = t.data[t.index] = Array(l), e = 0; e < l; e++)
        u[e] = $u;
    return t.index++, u;
  }
  function vu(l, t) {
    return typeof t == "function" ? t(l) : t;
  }
  function Wn(l) {
    var t = Cl();
    return wc(t, ml, l);
  }
  function wc(l, t, u) {
    var e = l.queue;
    if (e === null) throw Error(r(311));
    e.lastRenderedReducer = u;
    var a = l.baseQueue, n = e.pending;
    if (n !== null) {
      if (a !== null) {
        var i = a.next;
        a.next = n.next, n.next = i;
      }
      t.baseQueue = a = n, e.pending = null;
    }
    if (n = l.baseState, a === null) l.memoizedState = n;
    else {
      t = a.next;
      var c = i = null, f = null, y = t, S = !1;
      do {
        var E = y.lane & -536870913;
        if (E !== y.lane ? (P & E) === E : (ru & E) === E) {
          var d = y.revertLane;
          if (d === 0)
            f !== null && (f = f.next = {
              lane: 0,
              revertLane: 0,
              gesture: null,
              action: y.action,
              hasEagerState: y.hasEagerState,
              eagerState: y.eagerState,
              next: null
            }), E === ce && (S = !0);
          else if ((ru & d) === d) {
            y = y.next, d === ce && (S = !0);
            continue;
          } else
            E = {
              lane: 0,
              revertLane: y.revertLane,
              gesture: null,
              action: y.action,
              hasEagerState: y.hasEagerState,
              eagerState: y.eagerState,
              next: null
            }, f === null ? (c = f = E, i = n) : f = f.next = E, K.lanes |= d, xu |= d;
          E = y.action, re && u(n, E), n = y.hasEagerState ? y.eagerState : u(n, E);
        } else
          d = {
            lane: E,
            revertLane: y.revertLane,
            gesture: y.gesture,
            action: y.action,
            hasEagerState: y.hasEagerState,
            eagerState: y.eagerState,
            next: null
          }, f === null ? (c = f = d, i = n) : f = f.next = d, K.lanes |= E, xu |= E;
        y = y.next;
      } while (y !== null && y !== t);
      if (f === null ? i = n : f.next = c, !yt(n, l.memoizedState) && (Rl = !0, S && (u = xe, u !== null)))
        throw u;
      l.memoizedState = n, l.baseState = i, l.baseQueue = f, e.lastRenderedState = n;
    }
    return a === null && (e.lanes = 0), [l.memoizedState, e.dispatch];
  }
  function Fc(l) {
    var t = Cl(), u = t.queue;
    if (u === null) throw Error(r(311));
    u.lastRenderedReducer = l;
    var e = u.dispatch, a = u.pending, n = t.memoizedState;
    if (a !== null) {
      u.pending = null;
      var i = a = a.next;
      do
        n = l(n, i.action), i = i.next;
      while (i !== a);
      yt(n, t.memoizedState) || (Rl = !0), t.memoizedState = n, t.baseQueue === null && (t.baseState = n), u.lastRenderedState = n;
    }
    return [n, e];
  }
  function id(l, t, u) {
    var e = K, a = Cl(), n = $;
    if (n) {
      if (u === void 0) throw Error(r(407));
      u = u();
    } else u = t();
    var i = !yt(
      (ml || a).memoizedState,
      u
    );
    if (i && (a.memoizedState = u, Rl = !0), a = a.queue, Ic(od.bind(null, e, a, l), [
      l
    ]), l = a.getSnapshot !== t || i || pl !== null && (pl.memoizedState.tag & 1) !== 0, Le(
      l ? 9 : 8,
      { destroy: void 0 },
      fd.bind(null, e, a, u, t),
      null
    ), l) {
      if (e.flags |= 2048, gl === null) throw Error(r(349));
      n || (ru & 127) !== 0 || cd(e, t, u);
    }
    return u;
  }
  function cd(l, t, u) {
    l.flags |= 16384, l = { getSnapshot: t, value: u }, t = K.updateQueue, t === null ? (t = Fn(), K.updateQueue = t, t.stores = [l]) : (u = t.stores, u === null ? t.stores = [l] : u.push(l));
  }
  function fd(l, t, u, e) {
    t.value = u, t.getSnapshot = e, sd(t) && dd(l);
  }
  function od(l, t, u) {
    return u(function() {
      sd(t) && dd(l);
    });
  }
  function sd(l) {
    var t = l.getSnapshot;
    l = l.value;
    try {
      var u = t();
      return !yt(l, u);
    } catch {
      return !0;
    }
  }
  function dd(l) {
    var t = te(l, 2);
    t !== null && ct(t, l, 2);
  }
  function $c(l) {
    var t = Pl();
    if (typeof l == "function") {
      var u = l;
      if (l = u(), re) {
        Eu(!0);
        try {
          u();
        } finally {
          Eu(!1);
        }
      }
    }
    return t.memoizedState = t.baseState = l, t.queue = {
      pending: null,
      lanes: 0,
      dispatch: null,
      lastRenderedReducer: vu,
      lastRenderedState: l
    }, t;
  }
  function rd(l, t, u, e) {
    return l.baseState = u, wc(
      l,
      ml,
      typeof e == "function" ? e : vu
    );
  }
  function Ly(l, t, u, e, a) {
    if (Pn(l)) throw Error(r(485));
    if (l = t.action, l !== null) {
      var n = {
        payload: a,
        action: l,
        next: null,
        isTransition: !0,
        status: "pending",
        value: null,
        reason: null,
        listeners: [],
        then: function(i) {
          n.listeners.push(i);
        }
      };
      R.T !== null ? u(!0) : n.isTransition = !1, e(n), u = t.pending, u === null ? (n.next = t.pending = n, vd(t, n)) : (n.next = u.next, t.pending = u.next = n);
    }
  }
  function vd(l, t) {
    var u = t.action, e = t.payload, a = l.state;
    if (t.isTransition) {
      var n = R.T, i = {};
      i.types = n !== null ? n.types : null, R.T = i;
      try {
        var c = u(a, e), f = R.S;
        f !== null && f(i, c), yd(l, t, c);
      } catch (y) {
        Wc(l, t, y);
      } finally {
        n !== null && i.types !== null && (n.types = i.types), R.T = n;
      }
    } else
      try {
        n = u(a, e), yd(l, t, n);
      } catch (y) {
        Wc(l, t, y);
      }
  }
  function yd(l, t, u) {
    u !== null && typeof u == "object" && typeof u.then == "function" ? u.then(
      function(e) {
        md(l, t, e);
      },
      function(e) {
        return Wc(l, t, e);
      }
    ) : md(l, t, u);
  }
  function md(l, t, u) {
    t.status = "fulfilled", t.value = u, hd(t), l.state = u, t = l.pending, t !== null && (u = t.next, u === t ? l.pending = null : (u = u.next, t.next = u, vd(l, u)));
  }
  function Wc(l, t, u) {
    var e = l.pending;
    if (l.pending = null, e !== null) {
      e = e.next;
      do
        t.status = "rejected", t.reason = u, hd(t), t = t.next;
      while (t !== e);
    }
    l.action = null;
  }
  function hd(l) {
    l = l.listeners;
    for (var t = 0; t < l.length; t++) (0, l[t])();
  }
  function gd(l, t) {
    return t;
  }
  function Sd(l, t) {
    if ($) {
      var u = gl.formState;
      if (u !== null) {
        l: {
          var e = K;
          if ($) {
            if (bl) {
              t: {
                for (var a = bl, n = Ct; a.nodeType !== 8; ) {
                  if (!n) {
                    a = null;
                    break t;
                  }
                  if (a = Mt(
                    a.nextSibling
                  ), a === null) {
                    a = null;
                    break t;
                  }
                }
                n = a.data, a = n === "F!" || n === "F" ? a : null;
              }
              if (a) {
                bl = Mt(
                  a.nextSibling
                ), e = a.data === "F!";
                break l;
              }
            }
            Nu(e);
          }
          e = !1;
        }
        e && (t = u[0]);
      }
    }
    return u = Pl(), u.memoizedState = u.baseState = t, e = {
      pending: null,
      lanes: 0,
      dispatch: null,
      lastRenderedReducer: gd,
      lastRenderedState: t
    }, u.queue = e, u = Bd.bind(
      null,
      K,
      e
    ), e.dispatch = u, e = $c(!1), n = uf.bind(
      null,
      K,
      !1,
      e.queue
    ), e = Pl(), a = {
      state: t,
      dispatch: null,
      action: l,
      pending: null
    }, e.queue = a, u = Ly.bind(
      null,
      K,
      a,
      n,
      u
    ), a.dispatch = u, e.memoizedState = l, [t, u, !1];
  }
  function bd(l) {
    var t = Cl();
    return Td(t, ml, l);
  }
  function Td(l, t, u) {
    if (t = wc(
      l,
      t,
      gd
    )[0], l = Wn(vu)[0], typeof t == "object" && t !== null && typeof t.then == "function")
      try {
        var e = xa(t);
      } catch (i) {
        throw i === Ge ? Xn : i;
      }
    else e = t;
    t = Cl();
    var a = t.queue, n = a.dispatch;
    return u !== t.memoizedState && (K.flags |= 2048, Le(
      9,
      { destroy: void 0 },
      Zy.bind(null, a, u),
      null
    )), [e, n, l];
  }
  function Zy(l, t) {
    l.action = t;
  }
  function Ed(l) {
    var t = Cl(), u = ml;
    if (u !== null)
      return Td(t, u, l);
    Cl(), t = t.memoizedState, u = Cl();
    var e = u.queue.dispatch;
    return u.memoizedState = l, [t, e, !1];
  }
  function Le(l, t, u, e) {
    return l = { tag: l, create: u, deps: e, inst: t, next: null }, t = K.updateQueue, t === null && (t = Fn(), K.updateQueue = t), u = t.lastEffect, u === null ? t.lastEffect = l.next = l : (e = u.next, u.next = l, l.next = e, t.lastEffect = l), l;
  }
  function _d() {
    return Cl().memoizedState;
  }
  function In(l, t, u, e) {
    var a = Pl();
    K.flags |= l, a.memoizedState = Le(
      1 | t,
      { destroy: void 0 },
      u,
      e === void 0 ? null : e
    );
  }
  function kn(l, t, u, e) {
    var a = Cl();
    e = e === void 0 ? null : e;
    var n = a.memoizedState.inst;
    ml !== null && e !== null && Qc(e, ml.memoizedState.deps) ? a.memoizedState = Le(t, n, u, e) : (K.flags |= l, a.memoizedState = Le(
      1 | t,
      n,
      u,
      e
    ));
  }
  function Ad(l, t) {
    In(8390656, 8, l, t);
  }
  function Ic(l, t) {
    kn(2048, 8, l, t);
  }
  function Ky(l) {
    K.flags |= 4;
    var t = K.updateQueue;
    if (t === null)
      t = Fn(), K.updateQueue = t, t.events = [l];
    else {
      var u = t.events;
      u === null ? t.events = [l] : u.push(l);
    }
  }
  function zd(l) {
    var t = Cl().memoizedState;
    return Ky({ ref: t, nextImpl: l }), function() {
      if ((ol & 2) !== 0) throw Error(r(440));
      return t.impl.apply(void 0, arguments);
    };
  }
  function Od(l, t) {
    return kn(4, 2, l, t);
  }
  function Nd(l, t) {
    return kn(4, 4, l, t);
  }
  function Dd(l, t) {
    if (typeof t == "function") {
      l = l();
      var u = t(l);
      return function() {
        typeof u == "function" ? u() : t(null);
      };
    }
    if (t != null)
      return l = l(), t.current = l, function() {
        t.current = null;
      };
  }
  function Cd(l, t, u) {
    u = u != null ? u.concat([l]) : null, kn(4, 4, Dd.bind(null, t, l), u);
  }
  function kc() {
  }
  function Ud(l, t) {
    var u = Cl();
    t = t === void 0 ? null : t;
    var e = u.memoizedState;
    return t !== null && Qc(t, e[1]) ? e[0] : (u.memoizedState = [l, t], l);
  }
  function Md(l, t) {
    var u = Cl();
    t = t === void 0 ? null : t;
    var e = u.memoizedState;
    if (t !== null && Qc(t, e[1]))
      return e[0];
    if (e = l(), re) {
      Eu(!0);
      try {
        l();
      } finally {
        Eu(!1);
      }
    }
    return u.memoizedState = [e, t], e;
  }
  function Pc(l, t, u) {
    return u === void 0 || (ru & 1073741824) !== 0 && (P & 261930) === 0 ? l.memoizedState = t : (l.memoizedState = u, l = Xr(), K.lanes |= l, xu |= l, u);
  }
  function pd(l, t, u, e) {
    return yt(u, t) ? u : Ru.current !== null ? (l = Pc(l, u, e), yt(l, t) || (Rl = !0), l) : (ru & 106) === 0 || (ru & 1073741824) !== 0 && (P & 261930) === 0 ? (Rl = !0, l.memoizedState = u) : (l = Xr(), K.lanes |= l, xu |= l, t);
  }
  function Rd(l, t, u, e, a) {
    var n = L.p;
    L.p = n !== 0 && 8 > n ? n : 8;
    var i = R.T, c = {};
    c.types = i !== null ? i.types : null, R.T = c, uf(l, !1, t, u);
    try {
      var f = a(), y = R.S;
      if (y !== null && y(c, f), f !== null && typeof f == "object" && typeof f.then == "function") {
        var S = Xy(
          f,
          e
        );
        Ga(
          l,
          t,
          S,
          bt(l)
        );
      } else
        Ga(
          l,
          t,
          e,
          bt(l)
        );
    } catch (E) {
      Ga(
        l,
        t,
        { then: function() {
        }, status: "rejected", reason: E },
        bt()
      );
    } finally {
      L.p = n, i !== null && c.types !== null && (i.types = c.types), R.T = i;
    }
  }
  function Jy() {
  }
  function lf(l, t, u, e) {
    if (l.tag !== 5) throw Error(r(476));
    var a = Hd(l).queue;
    Rd(
      l,
      a,
      t,
      uu,
      u === null ? Jy : function() {
        return jd(l), u(e);
      }
    );
  }
  function Hd(l) {
    var t = l.memoizedState;
    if (t !== null) return t;
    t = {
      memoizedState: uu,
      baseState: uu,
      baseQueue: null,
      queue: {
        pending: null,
        lanes: 0,
        dispatch: null,
        lastRenderedReducer: vu,
        lastRenderedState: uu
      },
      next: null
    };
    var u = {};
    return t.next = {
      memoizedState: u,
      baseState: u,
      baseQueue: null,
      queue: {
        pending: null,
        lanes: 0,
        dispatch: null,
        lastRenderedReducer: vu,
        lastRenderedState: u
      },
      next: null
    }, l.memoizedState = t, l = l.alternate, l !== null && (l.memoizedState = t), t;
  }
  function jd(l) {
    var t = Hd(l);
    t.next === null && (t = l.alternate.memoizedState), Ga(
      l,
      t.next.queue,
      {},
      bt()
    );
  }
  function tf() {
    return Ll(fa);
  }
  function Yd() {
    return Cl().memoizedState;
  }
  function qd() {
    return Cl().memoizedState;
  }
  function wy(l) {
    for (var t = l.return; t !== null; ) {
      switch (t.tag) {
        case 24:
        case 3:
          var u = bt();
          l = Mu(u);
          var e = pu(t, l, u);
          e !== null && (ct(e, t, u), Ha(e, t, u)), t = { cache: Uc() }, l.payload = t;
          return;
      }
      t = t.return;
    }
  }
  function Fy(l, t, u) {
    var e = bt();
    u = {
      lane: e,
      revertLane: 0,
      gesture: null,
      action: u,
      hasEagerState: !1,
      eagerState: null,
      next: null
    }, Pn(l) ? xd(t, u) : (u = Tc(l, t, u, e), u !== null && (ct(u, l, e), Gd(u, t, e)));
  }
  function Bd(l, t, u) {
    var e = bt();
    Ga(l, t, u, e);
  }
  function Ga(l, t, u, e) {
    var a = {
      lane: e,
      revertLane: 0,
      gesture: null,
      action: u,
      hasEagerState: !1,
      eagerState: null,
      next: null
    };
    if (Pn(l)) xd(t, a);
    else {
      var n = l.alternate;
      if (l.lanes === 0 && (n === null || n.lanes === 0) && (n = t.lastRenderedReducer, n !== null))
        try {
          var i = t.lastRenderedState, c = n(i, u);
          if (a.hasEagerState = !0, a.eagerState = c, yt(c, i))
            return Mn(l, t, a, 0), gl === null && Un(), !1;
        } catch {
        } finally {
        }
      if (u = Tc(l, t, a, e), u !== null)
        return ct(u, l, e), Gd(u, t, e), !0;
    }
    return !1;
  }
  function uf(l, t, u, e) {
    if (e = {
      lane: 2,
      revertLane: wf(),
      gesture: null,
      action: e,
      hasEagerState: !1,
      eagerState: null,
      next: null
    }, Pn(l)) {
      if (t) throw Error(r(479));
    } else
      t = Tc(
        l,
        u,
        e,
        2
      ), t !== null && ct(t, l, 2);
  }
  function Pn(l) {
    var t = l.alternate;
    return l === K || t !== null && t === K;
  }
  function xd(l, t) {
    Qe = Jn = !0;
    var u = l.pending;
    u === null ? t.next = t : (t.next = u.next, u.next = t), l.pending = t;
  }
  function Gd(l, t, u) {
    if ((u & 4194048) !== 0) {
      var e = t.lanes;
      e &= l.pendingLanes, u |= e, t.lanes = u, Xo(l, u);
    }
  }
  var li = {
    readContext: Ll,
    use: $n,
    useCallback: Nl,
    useContext: Nl,
    useEffect: Nl,
    useImperativeHandle: Nl,
    useLayoutEffect: Nl,
    useInsertionEffect: Nl,
    useMemo: Nl,
    useReducer: Nl,
    useRef: Nl,
    useState: Nl,
    useDebugValue: Nl,
    useDeferredValue: Nl,
    useTransition: Nl,
    useSyncExternalStore: Nl,
    useId: Nl,
    useHostTransitionStatus: Nl,
    useFormState: Nl,
    useActionState: Nl,
    useOptimistic: Nl,
    useMemoCache: Nl,
    useCacheRefresh: Nl,
    useEffectEvent: Nl
  }, Xd = {
    readContext: Ll,
    use: $n,
    useCallback: function(l, t) {
      return Pl().memoizedState = [
        l,
        t === void 0 ? null : t
      ], l;
    },
    useContext: Ll,
    useEffect: Ad,
    useImperativeHandle: function(l, t, u) {
      u = u != null ? u.concat([l]) : null, In(
        4194308,
        4,
        Dd.bind(null, t, l),
        u
      );
    },
    useLayoutEffect: function(l, t) {
      return In(4194308, 4, l, t);
    },
    useInsertionEffect: function(l, t) {
      In(4, 2, l, t);
    },
    useMemo: function(l, t) {
      var u = Pl();
      t = t === void 0 ? null : t;
      var e = l();
      if (re) {
        Eu(!0);
        try {
          l();
        } finally {
          Eu(!1);
        }
      }
      return u.memoizedState = [e, t], e;
    },
    useReducer: function(l, t, u) {
      var e = Pl();
      if (u !== void 0) {
        var a = u(t);
        if (re) {
          Eu(!0);
          try {
            u(t);
          } finally {
            Eu(!1);
          }
        }
      } else a = t;
      return e.memoizedState = e.baseState = a, l = {
        pending: null,
        lanes: 0,
        dispatch: null,
        lastRenderedReducer: l,
        lastRenderedState: a
      }, e.queue = l, l = l.dispatch = Fy.bind(
        null,
        K,
        l
      ), [e.memoizedState, l];
    },
    useRef: function(l) {
      var t = Pl();
      return l = { current: l }, t.memoizedState = l;
    },
    useState: function(l) {
      l = $c(l);
      var t = l.queue, u = Bd.bind(null, K, t);
      return t.dispatch = u, [l.memoizedState, u];
    },
    useDebugValue: kc,
    useDeferredValue: function(l, t) {
      var u = Pl();
      return Pc(u, l, t);
    },
    useTransition: function() {
      var l = $c(!1);
      return l = Rd.bind(
        null,
        K,
        l.queue,
        !0,
        !1
      ), Pl().memoizedState = l, [!1, l];
    },
    useSyncExternalStore: function(l, t, u) {
      var e = K, a = Pl();
      if ($) {
        if (u === void 0)
          throw Error(r(407));
        u = u();
      } else {
        if (u = t(), gl === null)
          throw Error(r(349));
        (P & 127) !== 0 || cd(e, t, u);
      }
      a.memoizedState = u;
      var n = { value: u, getSnapshot: t };
      return a.queue = n, Ad(od.bind(null, e, n, l), [
        l
      ]), e.flags |= 2048, Le(
        9,
        { destroy: void 0 },
        fd.bind(
          null,
          e,
          n,
          u,
          t
        ),
        null
      ), u;
    },
    useId: function() {
      var l = Pl(), t = gl.identifierPrefix;
      if ($) {
        var u = Zt, e = Lt;
        u = (e & ~(1 << 32 - rt(e) - 1)).toString(32) + u, t = "_" + t + "R_" + u, u = wn++, 0 < u && (t += "H" + u.toString(32)), t += "_";
      } else
        u = Qy++, t = "_" + t + "r_" + u.toString(32) + "_";
      return l.memoizedState = t;
    },
    useHostTransitionStatus: tf,
    useFormState: Sd,
    useActionState: Sd,
    useOptimistic: function(l) {
      var t = Pl();
      t.memoizedState = t.baseState = l;
      var u = {
        pending: null,
        lanes: 0,
        dispatch: null,
        lastRenderedReducer: null,
        lastRenderedState: null
      };
      return t.queue = u, t = uf.bind(
        null,
        K,
        !0,
        u
      ), u.dispatch = t, [l, t];
    },
    useMemoCache: Jc,
    useCacheRefresh: function() {
      return Pl().memoizedState = wy.bind(
        null,
        K
      );
    },
    useEffectEvent: function(l) {
      var t = Pl(), u = { impl: l };
      return t.memoizedState = u, function() {
        if ((ol & 2) !== 0)
          throw Error(r(440));
        return u.impl.apply(void 0, arguments);
      };
    }
  }, Qd = {
    readContext: Ll,
    use: $n,
    useCallback: Ud,
    useContext: Ll,
    useEffect: Ic,
    useImperativeHandle: Cd,
    useInsertionEffect: Od,
    useLayoutEffect: Nd,
    useMemo: Md,
    useReducer: Wn,
    useRef: _d,
    useState: function() {
      return Wn(vu);
    },
    useDebugValue: kc,
    useDeferredValue: function(l, t) {
      var u = Cl();
      return pd(
        u,
        ml.memoizedState,
        l,
        t
      );
    },
    useTransition: function() {
      var l = Wn(vu)[0], t = Cl().memoizedState;
      return [
        typeof l == "boolean" ? l : xa(l),
        t
      ];
    },
    useSyncExternalStore: id,
    useId: Yd,
    useHostTransitionStatus: tf,
    useFormState: bd,
    useActionState: bd,
    useOptimistic: function(l, t) {
      var u = Cl();
      return rd(u, ml, l, t);
    },
    useMemoCache: Jc,
    useCacheRefresh: qd,
    useEffectEvent: zd
  }, $y = {
    readContext: Ll,
    use: $n,
    useCallback: Ud,
    useContext: Ll,
    useEffect: Ic,
    useImperativeHandle: Cd,
    useInsertionEffect: Od,
    useLayoutEffect: Nd,
    useMemo: Md,
    useReducer: Fc,
    useRef: _d,
    useState: function() {
      return Fc(vu);
    },
    useDebugValue: kc,
    useDeferredValue: function(l, t) {
      var u = Cl();
      return ml === null ? Pc(u, l, t) : pd(
        u,
        ml.memoizedState,
        l,
        t
      );
    },
    useTransition: function() {
      var l = Fc(vu)[0], t = Cl().memoizedState;
      return [
        typeof l == "boolean" ? l : xa(l),
        t
      ];
    },
    useSyncExternalStore: id,
    useId: Yd,
    useHostTransitionStatus: tf,
    useFormState: Ed,
    useActionState: Ed,
    useOptimistic: function(l, t) {
      var u = Cl();
      return ml !== null ? rd(u, ml, l, t) : (u.baseState = l, [l, u.queue.dispatch]);
    },
    useMemoCache: Jc,
    useCacheRefresh: qd,
    useEffectEvent: zd
  };
  function ef(l, t, u, e) {
    t = l.memoizedState, u = u(e, t), u = u == null ? t : W({}, t, u), l.memoizedState = u, l.lanes === 0 && (l.updateQueue.baseState = u);
  }
  var af = {
    enqueueSetState: function(l, t, u) {
      l = l._reactInternals;
      var e = bt(), a = Mu(e);
      a.payload = t, u != null && (a.callback = u), t = pu(l, a, e), t !== null && (ct(t, l, e), Ha(t, l, e));
    },
    enqueueReplaceState: function(l, t, u) {
      l = l._reactInternals;
      var e = bt(), a = Mu(e);
      a.tag = 1, a.payload = t, u != null && (a.callback = u), t = pu(l, a, e), t !== null && (ct(t, l, e), Ha(t, l, e));
    },
    enqueueForceUpdate: function(l, t) {
      l = l._reactInternals;
      var u = bt(), e = Mu(u);
      e.tag = 2, t != null && (e.callback = t), t = pu(l, e, u), t !== null && (ct(t, l, u), Ha(t, l, u));
    }
  };
  function Vd(l, t, u, e, a, n, i) {
    return l = l.stateNode, typeof l.shouldComponentUpdate == "function" ? l.shouldComponentUpdate(e, n, i) : t.prototype && t.prototype.isPureReactComponent ? !Oa(u, e) || !Oa(a, n) : !0;
  }
  function Ld(l, t, u, e) {
    l = t.state, typeof t.componentWillReceiveProps == "function" && t.componentWillReceiveProps(u, e), typeof t.UNSAFE_componentWillReceiveProps == "function" && t.UNSAFE_componentWillReceiveProps(u, e), t.state !== l && af.enqueueReplaceState(t, t.state, null);
  }
  function ve(l, t) {
    var u = t;
    if ("ref" in t) {
      u = {};
      for (var e in t)
        e !== "ref" && (u[e] = t[e]);
    }
    if (l = l.defaultProps) {
      u === t && (u = W({}, u));
      for (var a in l)
        u[a] === void 0 && (u[a] = l[a]);
    }
    return u;
  }
  function Zd(l) {
    Cn(l);
  }
  function Kd(l) {
    console.error(l);
  }
  function Jd(l) {
    Cn(l);
  }
  function ti(l, t) {
    try {
      var u = l.onUncaughtError;
      u(t.value, { componentStack: t.stack });
    } catch (e) {
      setTimeout(function() {
        throw e;
      });
    }
  }
  function wd(l, t, u) {
    try {
      var e = l.onCaughtError;
      e(u.value, {
        componentStack: u.stack,
        errorBoundary: t.tag === 1 ? t.stateNode : null
      });
    } catch (a) {
      setTimeout(function() {
        throw a;
      });
    }
  }
  function nf(l, t, u) {
    return u = Mu(u), u.tag = 3, u.payload = { element: null }, u.callback = function() {
      ti(l, t);
    }, u;
  }
  function Fd(l) {
    return l = Mu(l), l.tag = 3, l;
  }
  function $d(l, t, u, e) {
    var a = u.type.getDerivedStateFromError;
    if (typeof a == "function") {
      var n = e.value;
      l.payload = function() {
        return a(n);
      }, l.callback = function() {
        wd(t, u, e);
      };
    }
    var i = u.stateNode;
    i !== null && typeof i.componentDidCatch == "function" && (l.callback = function() {
      wd(t, u, e), typeof a != "function" && (Gu === null ? Gu = /* @__PURE__ */ new Set([this]) : Gu.add(this));
      var c = e.stack;
      this.componentDidCatch(e.value, {
        componentStack: c !== null ? c : ""
      });
    });
  }
  function Wy(l, t, u, e, a) {
    if (u.flags |= 32768, e !== null && typeof e == "object" && typeof e.then == "function") {
      if (t = u.alternate, t !== null && ne(
        t,
        u,
        a,
        !0
      ), u = Zl.current, u !== null) {
        switch (u.tag) {
          case 31:
          case 13:
          case 19:
            return Wl === null ? _i() : u.alternate === null && Dl === 0 && (Dl = 3), u.flags &= -257, u.flags |= 65536, u.lanes = a, e === Qn ? u.flags |= 16384 : (t = u.updateQueue, t === null ? u.updateQueue = /* @__PURE__ */ new Set([e]) : t.add(e), Zf(l, e, a)), !1;
          case 22:
            return u.flags |= 65536, e === Qn ? u.flags |= 16384 : (t = u.updateQueue, t === null ? (t = {
              transitions: null,
              markerInstances: null,
              retryQueue: /* @__PURE__ */ new Set([e])
            }, u.updateQueue = t) : (u = t.retryQueue, u === null ? t.retryQueue = /* @__PURE__ */ new Set([e]) : u.add(e)), Zf(l, e, a)), !1;
        }
        throw Error(r(435, u.tag));
      }
      return Zf(l, e, a), _i(), !1;
    }
    if ($)
      return t = Zl.current, t !== null ? ((t.flags & 65536) === 0 && (t.flags |= 256), t.flags |= 65536, t.lanes = a, e !== Oc && (l = Error(r(422), { cause: e }), Ca(Ot(l, u)))) : (e !== Oc && (t = Error(r(423), {
        cause: e
      }), Ca(
        Ot(t, u)
      )), l = l.current.alternate, l.flags |= 65536, a &= -a, l.lanes |= a, e = Ot(e, u), a = nf(
        l.stateNode,
        e,
        a
      ), Yc(l, a), Dl !== 4 && (Dl = 2)), !1;
    var n = Error(r(520), { cause: e });
    if (n = Ot(n, u), wa === null ? wa = [n] : wa.push(n), Dl !== 4 && (Dl = 2), t === null) return !0;
    e = Ot(e, u), u = t;
    do {
      switch (u.tag) {
        case 3:
          return u.flags |= 65536, l = a & -a, u.lanes |= l, l = nf(u.stateNode, e, l), Yc(u, l), !1;
        case 1:
          if (t = u.type, n = u.stateNode, (u.flags & 128) === 0 && (typeof t.getDerivedStateFromError == "function" || n !== null && typeof n.componentDidCatch == "function" && (Gu === null || !Gu.has(n))))
            return u.flags |= 65536, a &= -a, u.lanes |= a, a = Fd(a), $d(
              a,
              l,
              u,
              e
            ), Yc(u, a), !1;
          break;
        case 22:
          if (u.memoizedState !== null)
            return u.flags |= 65536, !1;
      }
      u = u.return;
    } while (u !== null);
    return !1;
  }
  var cf = Error(r(461)), Rl = !1;
  function jl(l, t, u, e) {
    t.child = l === null ? Ps(t, null, u, e) : de(
      t,
      l.child,
      u,
      e
    );
  }
  function Wd(l, t, u, e, a) {
    u = u.render;
    var n = t.ref;
    if ("ref" in e) {
      var i = {};
      for (var c in e)
        c !== "ref" && (i[c] = e[c]);
    } else i = e;
    return ie(t), e = Vc(
      l,
      t,
      u,
      i,
      n,
      a
    ), c = Lc(), l !== null && !Rl ? (Zc(l, t, a), yu(l, t, a)) : ($ && c && jn(t), t.flags |= 1, jl(l, t, e, a), t.child);
  }
  function Id(l, t, u, e, a) {
    if (l === null) {
      var n = u.type;
      return typeof n == "function" && !Ec(n) && n.defaultProps === void 0 && u.compare === null ? (t.tag = 15, t.type = n, kd(
        l,
        t,
        n,
        e,
        a
      )) : (l = Rn(
        u.type,
        null,
        e,
        t,
        t.mode,
        a
      ), l.ref = t.ref, l.return = t, t.child = l);
    }
    if (n = l.child, !mf(l, a)) {
      var i = n.memoizedProps;
      if (u = u.compare, u = u !== null ? u : Oa, u(i, e) && l.ref === t.ref)
        return yu(l, t, a);
    }
    return t.flags |= 1, l = fu(n, e), l.ref = t.ref, l.return = t, t.child = l;
  }
  function kd(l, t, u, e, a) {
    if (l !== null) {
      var n = l.memoizedProps;
      if (Oa(n, e) && l.ref === t.ref)
        if (Rl = !1, t.pendingProps = e = n, mf(l, a))
          (l.flags & 131072) !== 0 && (Rl = !0);
        else
          return t.lanes = l.lanes, yu(l, t, a);
    }
    return ff(
      l,
      t,
      u,
      e,
      a
    );
  }
  function Pd(l, t, u, e) {
    var a = e.children, n = l !== null ? l.memoizedState : null;
    if (l === null && t.stateNode === null && (t.stateNode = {
      _visibility: 1,
      _pendingMarkers: null,
      _retryCache: null,
      _transitions: null
    }), e.mode === "hidden") {
      if ((t.flags & 128) !== 0) {
        if (n = n !== null ? n.baseLanes | u : u, l !== null) {
          for (e = t.child = l.child, a = 0; e !== null; )
            a = a | e.lanes | e.childLanes, e = e.sibling;
          e = a & ~n;
        } else e = 0, t.child = null;
        return lr(
          l,
          t,
          n,
          u,
          e
        );
      }
      if ((u & 536870912) !== 0)
        t.memoizedState = { baseLanes: 0, cachePool: null }, l !== null && Gn(
          t,
          n !== null ? n.cachePool : null
        ), n !== null ? ud(t, n) : Bc(), ed(t);
      else
        return e = t.lanes = 536870912, lr(
          l,
          t,
          n !== null ? n.baseLanes | u : u,
          u,
          e
        );
    } else
      n !== null ? (Gn(t, n.cachePool), ud(t, n), ju(), t.memoizedState = null) : (l !== null && Gn(t, null), Bc(), ju());
    return jl(l, t, a, u), t.child;
  }
  function Xa(l, t) {
    return l !== null && l.tag === 22 || t.stateNode !== null || (t.stateNode = {
      _visibility: 1,
      _pendingMarkers: null,
      _retryCache: null,
      _transitions: null
    }), t.sibling;
  }
  function lr(l, t, u, e, a) {
    var n = pc();
    return n = n === null ? null : { parent: Ml._currentValue, pool: n }, t.memoizedState = {
      baseLanes: u,
      cachePool: n
    }, l !== null && Gn(t, null), Bc(), ed(t), l !== null && ne(l, t, e, !0), t.childLanes = a, null;
  }
  function ui(l, t) {
    return t = ei(
      { mode: t.mode, children: t.children },
      l.mode
    ), t.ref = l.ref, l.child = t, t.return = l, t;
  }
  function tr(l, t, u) {
    return de(t, l.child, null, u), l = ui(t, t.pendingProps), l.flags |= 2, mt(t), t.memoizedState = null, l;
  }
  function Iy(l, t, u) {
    var e = t.pendingProps, a = (t.flags & 128) !== 0;
    if (t.flags &= -129, l === null) {
      if ($) {
        if (e.mode === "hidden")
          return l = ui(t, e), t.lanes = 536870912, l.memoizedState = { baseLanes: 0, cachePool: null }, Xa(null, l);
        if (Gc(t), (l = bl) ? (l = D0(
          l,
          Ct
        ), l = l !== null && l.data === "&" ? l : null, l !== null && (t.memoizedState = {
          dehydrated: l,
          treeContext: zu !== null ? { id: Lt, overflow: Zt } : null,
          retryLane: 536870912,
          hydrationErrors: null
        }, u = xs(l), u.return = t, t.child = u, xl = t, bl = null)) : l = null, l === null) throw Nu(t);
        return t.lanes = 536870912, null;
      }
      return ui(t, e);
    }
    var n = l.memoizedState;
    if (n !== null) {
      var i = n.dehydrated;
      if (Gc(t), a)
        if (t.flags & 256)
          t.flags &= -257, t = tr(
            l,
            t,
            u
          );
        else if (t.memoizedState !== null)
          t.child = l.child, t.flags |= 128, t = null;
        else throw Error(r(558));
      else if (Rl || ne(l, t, u, !1), a = (u & l.childLanes) !== 0, Rl || a) {
        if (Ru.current === null) {
          if (e = gl, e !== null && (i = Qo(e, u), i !== 0 && i !== n.retryLane))
            throw n.retryLane = i, te(l, i), ct(e, l, i), cf;
          _i();
        }
        t = tr(
          l,
          t,
          u
        );
      } else
        l = n.treeContext, bl = Mt(i.nextSibling), xl = t, $ = !0, Ou = null, Ct = !1, l !== null && Qs(t, l), t = ui(t, e), t.flags |= 134221824;
      return t;
    }
    return l = fu(l.child, {
      mode: e.mode,
      children: e.children
    }), l.ref = t.ref, t.child = l, l.return = t, l;
  }
  function Ze(l, t) {
    var u = t.ref;
    if (u === null)
      l !== null && l.ref !== null && (t.flags |= 4194816);
    else {
      if (typeof u != "function" && typeof u != "object")
        throw Error(r(284));
      (l === null || l.ref !== u) && (t.flags |= 4194816);
    }
  }
  function ff(l, t, u, e, a) {
    return ie(t), u = Vc(
      l,
      t,
      u,
      e,
      void 0,
      a
    ), e = Lc(), l !== null && !Rl ? (Zc(l, t, a), yu(l, t, a)) : ($ && e && jn(t), t.flags |= 1, jl(l, t, u, a), t.child);
  }
  function ur(l, t, u, e, a, n) {
    return ie(t), t.updateQueue = null, u = nd(
      t,
      e,
      u,
      a
    ), ad(l), e = Lc(), l !== null && !Rl ? (Zc(l, t, n), yu(l, t, n)) : ($ && e && jn(t), t.flags |= 1, jl(l, t, u, n), t.child);
  }
  function er(l, t, u, e, a) {
    if (ie(t), t.stateNode === null) {
      var n = je, i = u.contextType;
      typeof i == "object" && i !== null && (n = Ll(i)), n = new u(e, n), t.memoizedState = n.state !== null && n.state !== void 0 ? n.state : null, n.updater = af, t.stateNode = n, n._reactInternals = t, n = t.stateNode, n.props = e, n.state = t.memoizedState, n.refs = {}, Hc(t), i = u.contextType, n.context = typeof i == "object" && i !== null ? Ll(i) : je, n.state = t.memoizedState, i = u.getDerivedStateFromProps, typeof i == "function" && (ef(
        t,
        u,
        i,
        e
      ), n.state = t.memoizedState), typeof u.getDerivedStateFromProps == "function" || typeof n.getSnapshotBeforeUpdate == "function" || typeof n.UNSAFE_componentWillMount != "function" && typeof n.componentWillMount != "function" || (i = n.state, typeof n.componentWillMount == "function" && n.componentWillMount(), typeof n.UNSAFE_componentWillMount == "function" && n.UNSAFE_componentWillMount(), i !== n.state && af.enqueueReplaceState(n, n.state, null), Ya(t, e, n, a), ja(), n.state = t.memoizedState), typeof n.componentDidMount == "function" && (t.flags |= 4194308), e = !0;
    } else if (l === null) {
      n = t.stateNode;
      var c = t.memoizedProps, f = ve(u, c);
      n.props = f;
      var y = n.context, S = u.contextType;
      i = je, typeof S == "object" && S !== null && (i = Ll(S));
      var E = u.getDerivedStateFromProps;
      S = typeof E == "function" || typeof n.getSnapshotBeforeUpdate == "function", c = t.pendingProps !== c, S || typeof n.UNSAFE_componentWillReceiveProps != "function" && typeof n.componentWillReceiveProps != "function" || (c || y !== i) && Ld(
        t,
        n,
        e,
        i
      ), Uu = !1;
      var d = t.memoizedState;
      n.state = d, Ya(t, e, n, a), ja(), y = t.memoizedState, c || d !== y || Uu ? (typeof E == "function" && (ef(
        t,
        u,
        E,
        e
      ), y = t.memoizedState), (f = Uu || Vd(
        t,
        u,
        f,
        e,
        d,
        y,
        i
      )) ? (S || typeof n.UNSAFE_componentWillMount != "function" && typeof n.componentWillMount != "function" || (typeof n.componentWillMount == "function" && n.componentWillMount(), typeof n.UNSAFE_componentWillMount == "function" && n.UNSAFE_componentWillMount()), typeof n.componentDidMount == "function" && (t.flags |= 4194308)) : (typeof n.componentDidMount == "function" && (t.flags |= 4194308), t.memoizedProps = e, t.memoizedState = y), n.props = e, n.state = y, n.context = i, e = f) : (typeof n.componentDidMount == "function" && (t.flags |= 4194308), e = !1);
    } else {
      n = t.stateNode, jc(l, t), i = t.memoizedProps, S = ve(u, i), n.props = S, E = t.pendingProps, d = n.context, y = u.contextType, f = je, typeof y == "object" && y !== null && (f = Ll(y)), c = u.getDerivedStateFromProps, (y = typeof c == "function" || typeof n.getSnapshotBeforeUpdate == "function") || typeof n.UNSAFE_componentWillReceiveProps != "function" && typeof n.componentWillReceiveProps != "function" || (i !== E || d !== f) && Ld(
        t,
        n,
        e,
        f
      ), Uu = !1, d = t.memoizedState, n.state = d, Ya(t, e, n, a), ja();
      var h = t.memoizedState;
      i !== E || d !== h || Uu || l !== null && l.dependencies !== null && Bn(l.dependencies) ? (typeof c == "function" && (ef(
        t,
        u,
        c,
        e
      ), h = t.memoizedState), (S = Uu || Vd(
        t,
        u,
        S,
        e,
        d,
        h,
        f
      ) || l !== null && l.dependencies !== null && Bn(l.dependencies)) ? (y || typeof n.UNSAFE_componentWillUpdate != "function" && typeof n.componentWillUpdate != "function" || (typeof n.componentWillUpdate == "function" && n.componentWillUpdate(e, h, f), typeof n.UNSAFE_componentWillUpdate == "function" && n.UNSAFE_componentWillUpdate(
        e,
        h,
        f
      )), typeof n.componentDidUpdate == "function" && (t.flags |= 4), typeof n.getSnapshotBeforeUpdate == "function" && (t.flags |= 1024)) : (typeof n.componentDidUpdate != "function" || i === l.memoizedProps && d === l.memoizedState || (t.flags |= 4), typeof n.getSnapshotBeforeUpdate != "function" || i === l.memoizedProps && d === l.memoizedState || (t.flags |= 1024), t.memoizedProps = e, t.memoizedState = h), n.props = e, n.state = h, n.context = f, e = S) : (typeof n.componentDidUpdate != "function" || i === l.memoizedProps && d === l.memoizedState || (t.flags |= 4), typeof n.getSnapshotBeforeUpdate != "function" || i === l.memoizedProps && d === l.memoizedState || (t.flags |= 1024), e = !1);
    }
    return n = e, Ze(l, t), e = (t.flags & 128) !== 0, n || e ? (n = t.stateNode, u = e && typeof u.getDerivedStateFromError != "function" ? null : n.render(), t.flags |= 1, l !== null && e ? (t.child = de(
      t,
      l.child,
      null,
      a
    ), t.child = de(
      t,
      null,
      u,
      a
    )) : jl(l, t, u, a), t.memoizedState = n.state, l = t.child) : l = yu(
      l,
      t,
      a
    ), l;
  }
  function ar(l, t, u, e) {
    return ee(), t.flags |= 256, jl(l, t, u, e), t.child;
  }
  var of = {
    dehydrated: null,
    treeContext: null,
    retryLane: 0,
    hydrationErrors: null
  };
  function sf(l) {
    return { baseLanes: l, cachePool: ws() };
  }
  function df(l, t, u) {
    return l = l !== null ? l.childLanes & ~u : 0, t && (l |= St), l;
  }
  function nr(l, t, u) {
    var e = t.pendingProps, a = !1, n = (t.flags & 128) !== 0, i;
    if ((i = n) || (i = l !== null && l.memoizedState === null ? !1 : (Kl.current & 2) !== 0), i && (a = !0, t.flags &= -129), i = (t.flags & 32) !== 0, t.flags &= -33, l === null) {
      if ($) {
        if (a ? Hu(t) : ju(), (l = bl) ? (l = D0(
          l,
          Ct
        ), l = l !== null && l.data !== "&" ? l : null, l !== null && (t.memoizedState = {
          dehydrated: l,
          treeContext: zu !== null ? { id: Lt, overflow: Zt } : null,
          retryLane: 536870912,
          hydrationErrors: null
        }, u = xs(l), u.return = t, t.child = u, xl = t, bl = null)) : l = null, l === null) throw Nu(t);
        return so(l) ? t.lanes = 32 : t.lanes = 536870912, null;
      }
      return n = e.children, e = e.fallback, a ? (ju(), a = t.mode, n = ei(
        { mode: "hidden", children: n },
        a
      ), e = ue(
        e,
        a,
        u,
        null
      ), n.return = t, e.return = t, n.sibling = e, t.child = n, e = t.child, e.memoizedState = sf(u), e.childLanes = df(
        l,
        i,
        u
      ), t.memoizedState = of, Xa(null, e)) : (Hu(t), rf(t, n));
    }
    var c = l.memoizedState;
    if (c !== null) {
      var f = c.dehydrated;
      if (f !== null)
        return ky(
          l,
          t,
          n,
          i,
          e,
          f,
          c,
          u
        );
    }
    return a ? (ju(), a = e.fallback, n = t.mode, c = l.child, f = c.sibling, e = fu(c, {
      mode: "hidden",
      children: e.children
    }), e.subtreeFlags = c.subtreeFlags & 1206910976, f !== null ? a = fu(f, a) : (a = ue(
      a,
      n,
      u,
      null
    ), a.flags |= 2), a.return = t, e.return = t, e.sibling = a, t.child = e, Xa(null, e), e = t.child, a = l.child.memoizedState, a === null ? a = sf(u) : (n = a.cachePool, n !== null ? (c = Ml._currentValue, n = n.parent !== c ? { parent: c, pool: c } : n) : n = ws(), a = {
      baseLanes: a.baseLanes | u,
      cachePool: n
    }), e.memoizedState = a, e.childLanes = df(
      l,
      i,
      u
    ), t.memoizedState = of, Xa(l.child, e)) : (Hu(t), u = l.child, l = u.sibling, u = fu(u, {
      mode: "visible",
      children: e.children
    }), u.return = t, u.sibling = null, l !== null && (i = t.deletions, i === null ? (t.deletions = [l], t.flags |= 16) : i.push(l)), t.child = u, t.memoizedState = null, u);
  }
  function rf(l, t) {
    return t = ei(
      { mode: "visible", children: t },
      l.mode
    ), t.return = l, l.child = t;
  }
  function ei(l, t) {
    return l = et(22, l, null, t), l.lanes = 0, l;
  }
  function ai(l, t, u) {
    return de(t, l.child, null, u), l = rf(
      t,
      t.pendingProps.children
    ), l.flags |= 2, t.memoizedState = null, l;
  }
  function ky(l, t, u, e, a, n, i, c) {
    if (u)
      return t.flags & 256 ? (Hu(t), t.flags &= -257, ai(
        l,
        t,
        c
      )) : t.memoizedState !== null ? (ju(), t.child = l.child, t.flags |= 128, null) : (ju(), n = a.fallback, i = t.mode, a = ei(
        { mode: "visible", children: a.children },
        i
      ), n = ue(
        n,
        i,
        c,
        null
      ), n.flags |= 2, a.return = t, n.return = t, a.sibling = n, t.child = a, de(t, l.child, null, c), a = t.child, a.memoizedState = sf(c), a.childLanes = df(
        l,
        e,
        c
      ), t.memoizedState = of, Xa(null, a));
    if (Hu(t), so(n)) {
      if (e = n.nextSibling && n.nextSibling.dataset, e) var f = e.dgst;
      return e = f, e !== "" && (a = Error(r(419)), a.stack = "", a.digest = e, Ca({ value: a, source: null, stack: null })), ai(
        l,
        t,
        c
      );
    }
    if (Rl || ne(l, t, c, !1), e = (c & l.childLanes) !== 0, Rl || e) {
      if (Ru.current !== null)
        return ai(
          l,
          t,
          c
        );
      if (e = gl, e !== null && (a = Qo(
        e,
        c
      ), a !== 0 && a !== i.retryLane))
        throw i.retryLane = a, te(l, a), ct(e, l, a), cf;
      return oo(n) || _i(), ai(
        l,
        t,
        c
      );
    }
    return oo(n) ? (t.flags |= 192, t.child = l.child, null) : (l = i.treeContext, bl = Mt(n.nextSibling), xl = t, $ = !0, Ou = null, Ct = !1, l !== null && Qs(t, l), t = rf(
      t,
      a.children
    ), t.flags |= 134221824, t);
  }
  function ir(l, t, u) {
    l.lanes |= t;
    var e = l.alternate;
    e !== null && (e.lanes |= t), qn(l.return, t, u);
  }
  function cr(l) {
    for (var t = null; l !== null; ) {
      var u = l.alternate;
      u !== null && Kn(u) === null && (t = l), l = l.sibling;
    }
    return t;
  }
  function ni(l, t, u, e, a, n) {
    var i = l.memoizedState;
    i === null ? l.memoizedState = {
      isBackwards: t,
      rendering: null,
      renderingStartTime: 0,
      last: e,
      tail: u,
      tailMode: a,
      treeForkCount: n
    } : (i.isBackwards = t, i.rendering = null, i.renderingStartTime = 0, i.last = e, i.tail = u, i.tailMode = a, i.treeForkCount = n);
  }
  function vf(l) {
    var t = l.child;
    for (l.child = null; t !== null; ) {
      var u = t.sibling;
      t.sibling = l.child, l.child = t, t = u;
    }
  }
  function yf(l, t, u) {
    var e = t.pendingProps, a = e.revealOrder, n = e.tail;
    e = e.children;
    var i = Kl.current;
    if (t.flags & 128)
      return qa(t, i), null;
    var c = (i & 2) !== 0;
    if (c ? (i = i & 1 | 2, t.flags |= 128) : i &= 1, qa(t, i), a === "backwards" && l !== null ? (vf(l), jl(l, t, e, u), vf(l)) : jl(l, t, e, u), e = $ ? Da : 0, !c && l !== null && (l.flags & 128) !== 0)
      l: for (l = t.child; l !== null; ) {
        if (l.tag === 13)
          l.memoizedState !== null && ir(l, u, t);
        else if (l.tag === 19)
          ir(l, u, t);
        else if (l.child !== null) {
          l.child.return = l, l = l.child;
          continue;
        }
        if (l === t) break l;
        for (; l.sibling === null; ) {
          if (l.return === null || l.return === t)
            break l;
          l = l.return;
        }
        l.sibling.return = l.return, l = l.sibling;
      }
    switch (a) {
      case "backwards":
        u = cr(t.child), u === null ? (a = t.child, t.child = null) : (a = u.sibling, u.sibling = null, vf(t)), ni(
          t,
          !0,
          a,
          null,
          n,
          e
        );
        break;
      case "unstable_legacy-backwards":
        for (u = null, a = t.child, t.child = null; a !== null; ) {
          if (l = a.alternate, l !== null && Kn(l) === null) {
            t.child = a;
            break;
          }
          l = a.sibling, a.sibling = u, u = a, a = l;
        }
        ni(
          t,
          !0,
          u,
          null,
          n,
          e
        );
        break;
      case "together":
        ni(
          t,
          !1,
          null,
          null,
          void 0,
          e
        );
        break;
      case "independent":
        t.memoizedState = null;
        break;
      default:
        u = cr(t.child), u === null ? (a = t.child, t.child = null) : (a = u.sibling, u.sibling = null), ni(
          t,
          !1,
          a,
          u,
          n,
          e
        );
    }
    return t.child;
  }
  function fr(l, t, u) {
    var e = t.pendingProps;
    return Du(t, t.type, e.value), jl(l, t, e.children, u), t.child;
  }
  function yu(l, t, u) {
    if (l !== null && (t.dependencies = l.dependencies), xu |= t.lanes, (u & t.childLanes) === 0)
      if (l !== null) {
        if (ne(
          l,
          t,
          u,
          !1
        ), (u & t.childLanes) === 0)
          return null;
      } else return null;
    if (l !== null && t.child !== l.child)
      throw Error(r(153));
    if (t.child !== null) {
      for (l = t.child, u = fu(l, l.pendingProps), t.child = u, u.return = t; l.sibling !== null; )
        l = l.sibling, u = u.sibling = fu(l, l.pendingProps), u.return = t;
      u.sibling = null;
    }
    return t.child;
  }
  function mf(l, t) {
    return (l.lanes & t) !== 0 ? !0 : (l = l.dependencies, !!(l !== null && Bn(l)));
  }
  function Py(l, t, u) {
    switch (t.tag) {
      case 3:
        sn(t, t.stateNode.containerInfo), Du(t, Ml, l.memoizedState.cache), ee();
        break;
      case 27:
      case 5:
        Qi(t);
        break;
      case 4:
        sn(t, t.stateNode.containerInfo);
        break;
      case 10:
        Du(
          t,
          t.type,
          t.memoizedProps.value
        );
        break;
      case 31:
        if (t.memoizedState !== null)
          return t.flags |= 128, Gc(t), null;
        break;
      case 13:
        var e = t.memoizedState;
        if (e !== null) {
          if (e.dehydrated !== null)
            return Hu(t), t.flags |= 128, null;
          e = ne(
            l,
            t,
            u,
            !1
          );
          var a = t.child.childLanes;
          return e || (u & a) !== 0 ? nr(l, t, u) : (Hu(t), l = yu(
            l,
            t,
            u
          ), l !== null ? l.sibling : null);
        }
        Hu(t);
        break;
      case 19:
        if (t.flags & 128)
          return yf(
            l,
            t,
            u
          );
        if (a = (l.flags & 128) !== 0, e = (u & t.childLanes) !== 0, e || (ne(
          l,
          t,
          u,
          !1
        ), e = (u & t.childLanes) !== 0), a) {
          if (e)
            return yf(
              l,
              t,
              u
            );
          t.flags |= 128;
        }
        if (a = t.memoizedState, a !== null && (a.rendering = null, a.tail = null, a.lastEffect = null), qa(t, Kl.current), e) break;
        return null;
      case 22:
        return t.lanes = 0, Pd(
          l,
          t,
          u,
          t.pendingProps
        );
      case 24:
        Du(t, Ml, l.memoizedState.cache);
    }
    return yu(l, t, u);
  }
  function or(l, t, u) {
    if (l !== null)
      if (l.memoizedProps !== t.pendingProps)
        Rl = !0;
      else {
        if (!mf(l, u) && (t.flags & 128) === 0)
          return Rl = !1, Py(
            l,
            t,
            u
          );
        Rl = (l.flags & 131072) !== 0;
      }
    else
      Rl = !1, $ && (t.flags & 1048576) !== 0 && Xs(t, Da, t.index);
    switch (t.lanes = 0, t.tag) {
      case 16:
        l: {
          var e = t.pendingProps;
          if (l = oe(t.elementType), t.type = l, typeof l == "function")
            Ec(l) ? (e = ve(l, e), t.tag = 1, t = er(
              null,
              t,
              l,
              e,
              u
            )) : (t.tag = 0, t = ff(
              null,
              t,
              l,
              e,
              u
            ));
          else {
            if (l != null) {
              var a = l.$$typeof;
              if (a === C) {
                t.tag = 11, t = Wd(
                  null,
                  t,
                  l,
                  e,
                  u
                );
                break l;
              } else if (a === hl) {
                t.tag = 14, t = Id(
                  null,
                  t,
                  l,
                  e,
                  u
                );
                break l;
              } else if (a === ql) {
                t.tag = 10, t.type = l, t = fr(
                  null,
                  t,
                  u
                );
                break l;
              }
            }
            throw t = al(l) || l, Error(r(306, t, ""));
          }
        }
        return t;
      case 0:
        return ff(
          l,
          t,
          t.type,
          t.pendingProps,
          u
        );
      case 1:
        return e = t.type, a = ve(
          e,
          t.pendingProps
        ), er(
          l,
          t,
          e,
          a,
          u
        );
      case 3:
        l: {
          if (sn(
            t,
            t.stateNode.containerInfo
          ), l === null) throw Error(r(387));
          e = t.pendingProps;
          var n = t.memoizedState;
          a = n.element, jc(l, t), Ya(t, e, null, u);
          var i = t.memoizedState;
          if (e = i.cache, Du(t, Ml, e), e !== n.cache && Cc(
            t,
            [Ml],
            u,
            !0
          ), ja(), e = i.element, n.isDehydrated)
            if (n = {
              element: e,
              isDehydrated: !1,
              cache: i.cache
            }, t.updateQueue.baseState = n, t.memoizedState = n, t.flags & 256) {
              t = ar(
                l,
                t,
                e,
                u
              );
              break l;
            } else if (e !== a) {
              a = Ot(
                Error(r(424)),
                t
              ), Ca(a), t = ar(
                l,
                t,
                e,
                u
              );
              break l;
            } else {
              switch (l = t.stateNode.containerInfo, l.nodeType) {
                case 9:
                  l = l.body;
                  break;
                default:
                  l = l.nodeName === "HTML" ? l.ownerDocument.body : l;
              }
              for (bl = Mt(l.firstChild), xl = t, $ = !0, Ou = null, Ct = !0, u = Ps(
                t,
                null,
                e,
                u
              ), t.child = u; u; )
                u.flags = u.flags & -3 | 134221824, u = u.sibling;
            }
          else {
            if (ee(), e === a) {
              t = yu(
                l,
                t,
                u
              );
              break l;
            }
            jl(l, t, e, u);
          }
          t = t.child;
        }
        return t;
      case 26:
        return Ze(l, t), l === null ? (u = j0(
          t.type,
          null,
          t.pendingProps,
          null
        )) ? t.memoizedState = u : $ || (t.stateNode = v0(
          t.type,
          t.pendingProps,
          bu.current,
          t
        )) : t.memoizedState = j0(
          t.type,
          l.memoizedProps,
          t.pendingProps,
          l.memoizedState
        ), null;
      case 27:
        return Qi(t), l === null && $ && (e = t.stateNode = M0(
          t.type,
          t.pendingProps,
          bu.current
        ), xl = t, Ct = !0, a = bl, Vu(t.type) ? (ro = a, bl = Mt(e.firstChild)) : bl = a), jl(
          l,
          t,
          t.pendingProps.children,
          u
        ), Ze(l, t), l === null && (t.flags |= 4194304), t.child;
      case 5:
        return l === null && $ && ((a = e = bl) && (e = wm(
          e,
          t.type,
          t.pendingProps,
          Ct
        ), e !== null ? (t.stateNode = e, xl = t, bl = Mt(e.firstChild), Ct = !1, a = !0) : a = !1), a || Nu(t)), Qi(t), a = t.type, n = t.pendingProps, i = l !== null ? l.memoizedProps : null, e = n.children, uo(a, n) ? e = null : i !== null && uo(a, i) && (t.flags |= 32), t.memoizedState !== null && (a = Vc(
          l,
          t,
          Vy,
          null,
          null,
          u
        ), fa._currentValue = a), Ze(l, t), jl(l, t, e, u), t.child;
      case 6:
        return l === null && $ && ((l = u = bl) && (u = Fm(
          u,
          t.pendingProps,
          Ct
        ), u !== null ? (t.stateNode = u, xl = t, bl = null, l = !0) : l = !1), l || Nu(t)), null;
      case 13:
        return nr(l, t, u);
      case 4:
        return sn(
          t,
          t.stateNode.containerInfo
        ), e = t.pendingProps, l === null ? t.child = de(
          t,
          null,
          e,
          u
        ) : jl(l, t, e, u), t.child;
      case 11:
        return Wd(
          l,
          t,
          t.type,
          t.pendingProps,
          u
        );
      case 7:
        return e = t.pendingProps, Ze(l, t), jl(l, t, e, u), t.child;
      case 8:
        return jl(
          l,
          t,
          t.pendingProps.children,
          u
        ), t.child;
      case 12:
        return jl(
          l,
          t,
          t.pendingProps.children,
          u
        ), t.child;
      case 10:
        return fr(l, t, u);
      case 9:
        return a = t.type._context, e = t.pendingProps.children, ie(t), a = Ll(a), e = e(a), t.flags |= 1, jl(l, t, e, u), t.child;
      case 14:
        return Id(
          l,
          t,
          t.type,
          t.pendingProps,
          u
        );
      case 15:
        return kd(
          l,
          t,
          t.type,
          t.pendingProps,
          u
        );
      case 19:
        return yf(l, t, u);
      case 31:
        return Iy(l, t, u);
      case 22:
        return Pd(
          l,
          t,
          u,
          t.pendingProps
        );
      case 24:
        return ie(t), e = Ll(Ml), l === null ? (a = pc(), a === null && (a = gl, n = Uc(), a.pooledCache = n, n.refCount++, n !== null && (a.pooledCacheLanes |= u), a = n), t.memoizedState = { parent: e, cache: a }, Hc(t), Du(t, Ml, a)) : ((l.lanes & u) !== 0 && (jc(l, t), Ya(t, null, null, u), ja()), a = l.memoizedState, n = t.memoizedState, a.parent !== e ? (a = { parent: e, cache: e }, t.memoizedState = a, t.lanes === 0 && (t.memoizedState = t.updateQueue.baseState = a), Du(t, Ml, e)) : (e = n.cache, Du(t, Ml, e), e !== a.cache && Cc(
          t,
          [Ml],
          u,
          !0
        ))), jl(
          l,
          t,
          t.pendingProps.children,
          u
        ), t.child;
      case 30:
        return t.stateNode === null && (t.stateNode = {
          autoName: null,
          paired: null,
          clones: null,
          ref: null
        }), e = t.pendingProps, e.name != null && e.name !== "auto" ? t.flags |= l === null ? 18882560 : 18874368 : $ && jn(t), l !== null && l.memoizedProps.name !== e.name ? t.flags |= 4194816 : Ze(l, t), jl(l, t, e.children, u), t.child;
      case 29:
        throw t.pendingProps;
    }
    throw Error(r(156, t.tag));
  }
  function mu(l) {
    l.flags |= 4;
  }
  function hf(l, t, u, e, a) {
    var n;
    if ((n = (l.mode & 32) !== 0) && (n = u === null ? x0(t, e) : x0(t, e) && (e.src !== u.src || e.srcSet !== u.srcSet)), n) {
      if (l.flags |= 16777216, (a & 335544128) === a)
        if (l.stateNode.complete) l.flags |= 8192;
        else if (Zr()) l.flags |= 8192;
        else
          throw se = Qn, Rc;
    } else l.flags &= -16777217;
  }
  function sr(l, t) {
    if (t.type !== "stylesheet" || (t.state.loading & 4) !== 0)
      l.flags &= -16777217;
    else if (l.flags |= 16777216, !G0(t))
      if (Zr()) l.flags |= 8192;
      else
        throw se = Qn, Rc;
  }
  function ii(l, t) {
    t !== null && (l.flags |= 4), l.flags & 16384 && (t = l.tag !== 22 ? xo() : 536870912, l.lanes |= t, $e |= t);
  }
  function Qa(l, t) {
    if (!$)
      switch (l.tailMode) {
        case "visible":
          break;
        case "collapsed":
          for (var u = l.tail, e = null; u !== null; )
            u.alternate !== null && (e = u), u = u.sibling;
          e === null ? t || l.tail === null ? l.tail = null : l.tail.sibling = null : e.sibling = null;
          break;
        default:
          for (t = l.tail, u = null; t !== null; )
            t.alternate !== null && (u = t), t = t.sibling;
          u === null ? l.tail = null : u.sibling = null;
      }
  }
  function Tl(l) {
    var t = l.alternate !== null && l.alternate.child === l.child, u = 0, e = 0;
    if (t)
      for (var a = l.child; a !== null; )
        u |= a.lanes | a.childLanes, e |= a.subtreeFlags & 1206910976, e |= a.flags & 1206910976, a.return = l, a = a.sibling;
    else
      for (a = l.child; a !== null; )
        u |= a.lanes | a.childLanes, e |= a.subtreeFlags, e |= a.flags, a.return = l, a = a.sibling;
    return l.subtreeFlags |= e, l.childLanes = u, t;
  }
  function lm(l, t, u) {
    var e = t.pendingProps;
    switch (zc(t), t.tag) {
      case 16:
      case 15:
      case 0:
      case 11:
      case 7:
      case 8:
      case 12:
      case 9:
      case 14:
        return Tl(t), null;
      case 1:
        return Tl(t), null;
      case 3:
        return u = t.stateNode, e = null, l !== null && (e = l.memoizedState.cache), t.memoizedState.cache !== e && (t.flags |= 2048), du(Ml), Ee(), u.pendingContext && (u.context = u.pendingContext, u.pendingContext = null), (l === null || l.child === null) && (Be(t) ? mu(t) : l === null || l.memoizedState.isDehydrated && (t.flags & 256) === 0 || (t.flags |= 1024, Nc())), Tl(t), null;
      case 26:
        var a = t.type, n = t.memoizedState;
        return l === null ? (mu(t), n !== null ? (Tl(t), sr(t, n)) : (Tl(t), hf(
          t,
          a,
          null,
          e,
          u
        ))) : n ? n !== l.memoizedState ? (mu(t), Tl(t), sr(t, n)) : (Tl(t), t.flags &= -16777217) : (l = l.memoizedProps, l !== e && mu(t), Tl(t), hf(
          t,
          a,
          l,
          e,
          u
        )), null;
      case 27:
        if (dn(t), u = bu.current, a = t.type, l !== null && t.stateNode != null)
          l.memoizedProps !== e && mu(t);
        else {
          if (!e) {
            if (t.stateNode === null)
              throw Error(r(166));
            return Tl(t), t.subtreeFlags &= -33554433, null;
          }
          l = Qt.current, Be(t) ? Vs(t) : (l = M0(a, e, u), t.stateNode = l, mu(t));
        }
        return Tl(t), t.subtreeFlags &= -33554433, null;
      case 5:
        if (dn(t), a = t.type, l !== null && t.stateNode != null)
          l.memoizedProps !== e && mu(t);
        else {
          if (!e) {
            if (t.stateNode === null)
              throw Error(r(166));
            return Tl(t), t.subtreeFlags &= -33554433, null;
          }
          if (n = Qt.current, Be(t))
            Vs(t);
          else {
            var i = ka(
              bu.current
            );
            switch (n) {
              case 1:
                n = i.createElementNS(
                  "http://www.w3.org/2000/svg",
                  a
                );
                break;
              case 2:
                n = i.createElementNS(
                  "http://www.w3.org/1998/Math/MathML",
                  a
                );
                break;
              default:
                switch (a) {
                  case "svg":
                    n = i.createElementNS(
                      "http://www.w3.org/2000/svg",
                      a
                    );
                    break;
                  case "math":
                    n = i.createElementNS(
                      "http://www.w3.org/1998/Math/MathML",
                      a
                    );
                    break;
                  case "script":
                    n = i.createElement("div"), n.innerHTML = "<script><\/script>", n = n.removeChild(
                      n.firstChild
                    );
                    break;
                  case "select":
                    n = typeof e.is == "string" ? i.createElement("select", {
                      is: e.is
                    }) : i.createElement("select"), e.multiple ? n.multiple = !0 : e.size && (n.size = e.size);
                    break;
                  default:
                    n = typeof e.is == "string" ? i.createElement(a, { is: e.is }) : i.createElement(a);
                }
            }
            n[Vl] = t, n[ut] = e;
            l: for (i = t.child; i !== null; ) {
              if (i.tag === 5 || i.tag === 6)
                n.appendChild(i.stateNode);
              else if (i.tag !== 4 && i.tag !== 27 && i.child !== null) {
                i.child.return = i, i = i.child;
                continue;
              }
              if (i === t) break l;
              for (; i.sibling === null; ) {
                if (i.return === null || i.return === t)
                  break l;
                i = i.return;
              }
              i.sibling.return = i.return, i = i.sibling;
            }
            t.stateNode = n;
            l: switch (wl(n, a, e), a) {
              case "button":
              case "input":
              case "select":
              case "textarea":
                e = !!e.autoFocus;
                break l;
              case "img":
                e = !0;
                break l;
              default:
                e = !1;
            }
            e && mu(t);
          }
        }
        return Tl(t), t.subtreeFlags &= -33554433, hf(
          t,
          t.type,
          l === null ? null : l.memoizedProps,
          t.pendingProps,
          u
        ), null;
      case 6:
        if (l && t.stateNode != null)
          l.memoizedProps !== e && mu(t);
        else {
          if (typeof e != "string" && t.stateNode === null)
            throw Error(r(166));
          if (l = bu.current, Be(t)) {
            if (l = t.stateNode, u = t.memoizedProps, e = null, a = xl, a !== null)
              switch (a.tag) {
                case 27:
                case 5:
                  e = a.memoizedProps;
              }
            l[Vl] = t, l = !!(l.nodeValue === u || e !== null && e.suppressHydrationWarning === !0 || o0(l.nodeValue, u)), l || Nu(t, !0);
          } else
            l = ka(l).createTextNode(
              e
            ), l[Vl] = t, t.stateNode = l;
        }
        return Tl(t), null;
      case 31:
        if (u = t.memoizedState, l === null || l.memoizedState !== null) {
          if (e = Be(t), u !== null) {
            if (l === null) {
              if (!e) throw Error(r(318));
              if (l = t.memoizedState, l = l !== null ? l.dehydrated : null, !l) throw Error(r(557));
              l[Vl] = t;
            } else
              ee(), (t.flags & 128) === 0 && (t.memoizedState = null), t.flags |= 4;
            Tl(t), l = !1;
          } else
            u = Nc(), l !== null && l.memoizedState !== null && (l.memoizedState.hydrationErrors = u), l = !0;
          if (!l)
            return t.flags & 256 ? (mt(t), t) : (mt(t), null);
          if ((t.flags & 128) !== 0)
            throw Error(r(558));
        }
        return Tl(t), null;
      case 13:
        if (e = t.memoizedState, l === null || l.memoizedState !== null && l.memoizedState.dehydrated !== null) {
          if (a = Be(t), e !== null && e.dehydrated !== null) {
            if (l === null) {
              if (!a) throw Error(r(318));
              if (a = t.memoizedState, a = a !== null ? a.dehydrated : null, !a) throw Error(r(317));
              a[Vl] = t;
            } else
              ee(), (t.flags & 128) === 0 && (t.memoizedState = null), t.flags |= 4;
            Tl(t), a = !1;
          } else
            a = Nc(), l !== null && l.memoizedState !== null && (l.memoizedState.hydrationErrors = a), a = !0;
          if (!a)
            return t.flags & 256 ? (mt(t), t) : (mt(t), null);
        }
        return mt(t), (t.flags & 128) !== 0 ? (t.lanes = u, t) : (u = e !== null, l = l !== null && l.memoizedState !== null, u && (e = t.child, a = null, e.alternate !== null && e.alternate.memoizedState !== null && e.alternate.memoizedState.cachePool !== null && (a = e.alternate.memoizedState.cachePool.pool), n = null, e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), n !== a && (e.flags |= 2048)), u !== l && u && (t.child.flags |= 8192), ii(t, t.updateQueue), Tl(t), null);
      case 4:
        return Ee(), l === null && If(t.stateNode.containerInfo), t.flags |= 67108864, Tl(t), null;
      case 10:
        return du(t.type), Tl(t), null;
      case 19:
        if (Xc(t), e = t.memoizedState, e === null) return Tl(t), null;
        if (a = (t.flags & 128) !== 0, n = e.rendering, n === null)
          if (a) Qa(e, !1);
          else {
            if (Dl !== 0 || l !== null && (l.flags & 128) !== 0)
              for (l = t.child; l !== null; ) {
                if (n = Kn(l), n !== null) {
                  for (t.flags |= 128, Qa(e, !1), l = n.updateQueue, t.updateQueue = l, ii(t, l), t.subtreeFlags = 0, l = u, u = t.child; u !== null; )
                    Bs(u, l), u = u.sibling;
                  return qa(
                    t,
                    Kl.current & 1 | 2
                  ), $ && ou(t, e.treeForkCount), t.child;
                }
                l = l.sibling;
              }
            e.tail !== null && st() > Si && (t.flags |= 128, a = !0, Qa(e, !1), t.lanes = 4194304);
          }
        else {
          if (!a)
            if (l = Kn(n), l !== null) {
              if (t.flags |= 128, a = !0, l = l.updateQueue, t.updateQueue = l, ii(t, l), Qa(e, !0), e.tail === null && e.tailMode !== "collapsed" && e.tailMode !== "visible" && !n.alternate && !$)
                return Tl(t), null;
            } else
              2 * st() - e.renderingStartTime > Si && u !== 536870912 && (t.flags |= 128, a = !0, Qa(e, !1), t.lanes = 4194304);
          e.isBackwards ? (n.sibling = t.child, t.child = n) : (l = e.last, l !== null ? l.sibling = n : t.child = n, e.last = n);
        }
        if (e.tail !== null) {
          l = e.tail;
          l: {
            for (u = l; u !== null; ) {
              if (u.alternate !== null) {
                u = !1;
                break l;
              }
              u = u.sibling;
            }
            u = !0;
          }
          return e.rendering = l, e.tail = l.sibling, e.renderingStartTime = st(), l.sibling = null, n = Kl.current, n = a ? n & 1 | 2 : n & 1, e.tailMode === "visible" || e.tailMode === "collapsed" || !u || $ ? qa(t, n) : (u = n, Sl(Zl, t), Sl(Kl, u), Wl === null && (Wl = t)), $ && ou(t, e.treeForkCount), l;
        }
        return Tl(t), null;
      case 22:
      case 23:
        return mt(t), xc(), e = t.memoizedState !== null, l !== null ? l.memoizedState !== null !== e && (t.flags |= 8192) : e && (t.flags |= 8192), e ? (u & 536870912) !== 0 && (t.flags & 128) === 0 && (Tl(t), t.subtreeFlags & 6 && (t.flags |= 8192)) : Tl(t), u = t.updateQueue, u !== null && ii(t, u.retryQueue), u = null, l !== null && l.memoizedState !== null && l.memoizedState.cachePool !== null && (u = l.memoizedState.cachePool.pool), e = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (e = t.memoizedState.cachePool.pool), e !== u && (t.flags |= 2048), l !== null && Ql(fe), null;
      case 24:
        return u = null, l !== null && (u = l.memoizedState.cache), t.memoizedState.cache !== u && (t.flags |= 2048), du(Ml), Tl(t), null;
      case 25:
        return null;
      case 30:
        return t.flags |= 33554432, Tl(t), null;
    }
    throw Error(r(156, t.tag));
  }
  function tm(l, t) {
    switch (zc(t), t.tag) {
      case 1:
        return l = t.flags, l & 65536 ? (t.flags = l & -65537 | 128, t) : null;
      case 3:
        return du(Ml), Ee(), l = t.flags, (l & 65536) !== 0 && (l & 128) === 0 ? (t.flags = l & -65537 | 128, t) : null;
      case 26:
      case 27:
      case 5:
        return dn(t), null;
      case 31:
        if (t.memoizedState !== null) {
          if (mt(t), t.alternate === null)
            throw Error(r(340));
          ee();
        }
        return l = t.flags, l & 65536 ? (t.flags = l & -65537 | 128, t) : null;
      case 13:
        if (mt(t), l = t.memoizedState, l !== null && l.dehydrated !== null) {
          if (t.alternate === null)
            throw Error(r(340));
          ee();
        }
        return l = t.flags, l & 65536 ? (t.flags = l & -65537 | 128, t) : null;
      case 19:
        return Xc(t), l = t.flags, l & 65536 ? (t.flags = l & -65537 | 128, l = t.memoizedState, l !== null && (l.rendering = null, l.tail = null), t.flags |= 4, t) : null;
      case 4:
        return Ee(), null;
      case 10:
        return du(t.type), null;
      case 22:
      case 23:
        return mt(t), xc(), l !== null && Ql(fe), l = t.flags, l & 65536 ? (t.flags = l & -65537 | 128, t) : null;
      case 24:
        return du(Ml), null;
      case 25:
        return null;
      default:
        return null;
    }
  }
  function dr(l, t) {
    switch (zc(t), t.tag) {
      case 3:
        du(Ml), Ee();
        break;
      case 26:
      case 27:
      case 5:
        dn(t);
        break;
      case 4:
        Ee();
        break;
      case 31:
        t.memoizedState !== null && mt(t);
        break;
      case 13:
        mt(t);
        break;
      case 19:
        Xc(t);
        break;
      case 10:
        du(t.type);
        break;
      case 22:
      case 23:
        mt(t), xc(), l !== null && Ql(fe);
        break;
      case 24:
        du(Ml);
    }
  }
  function Va(l, t) {
    try {
      var u = t.updateQueue, e = u !== null ? u.lastEffect : null;
      if (e !== null) {
        var a = e.next;
        u = a;
        do {
          if ((u.tag & l) === l) {
            e = void 0;
            var n = u.create, i = u.inst;
            e = n(), i.destroy = e;
          }
          u = u.next;
        } while (u !== a);
      }
    } catch (c) {
      vl(t, t.return, c);
    }
  }
  function Yu(l, t, u) {
    try {
      var e = t.updateQueue, a = e !== null ? e.lastEffect : null;
      if (a !== null) {
        var n = a.next;
        e = n;
        do {
          if ((e.tag & l) === l) {
            var i = e.inst, c = i.destroy;
            if (c !== void 0) {
              i.destroy = void 0, a = t;
              var f = u, y = c;
              try {
                y();
              } catch (S) {
                vl(
                  a,
                  f,
                  S
                );
              }
            }
          }
          e = e.next;
        } while (e !== n);
      }
    } catch (S) {
      vl(t, t.return, S);
    }
  }
  function rr(l) {
    var t = l.updateQueue;
    if (t !== null) {
      var u = l.stateNode;
      try {
        td(t, u);
      } catch (e) {
        vl(l, l.return, e);
      }
    }
  }
  function vr(l, t, u) {
    u.props = ve(
      l.type,
      l.memoizedProps
    ), u.state = l.memoizedState;
    try {
      u.componentWillUnmount();
    } catch (e) {
      vl(l, t, e);
    }
  }
  function Kt(l, t) {
    try {
      var u = l.ref;
      if (u !== null) {
        switch (l.tag) {
          case 26:
          case 27:
          case 5:
            var e = l.stateNode;
            break;
          case 30:
            var a = l.stateNode, n = iu(l.memoizedProps, a);
            (a.ref === null || a.ref.name !== n) && (a.ref = T0(n)), e = a.ref;
            break;
          case 7:
            if (l.stateNode === null) {
              var i = new Tt(l);
              b(
                l.child,
                !1,
                Km,
                i,
                void 0,
                void 0
              ), l.stateNode = i;
            }
            e = l.stateNode;
            break;
          default:
            e = l.stateNode;
        }
        typeof u == "function" ? l.refCleanup = u(e) : u.current = e;
      }
    } catch (c) {
      vl(l, t, c);
    }
  }
  function Jl(l, t) {
    var u = l.ref, e = l.refCleanup;
    if (u !== null)
      if (typeof e == "function")
        try {
          e();
        } catch (a) {
          vl(l, t, a);
        } finally {
          l.refCleanup = null, l = l.alternate, l != null && (l.refCleanup = null);
        }
      else if (typeof u == "function")
        try {
          u(null);
        } catch (a) {
          vl(l, t, a);
        }
      else u.current = null;
  }
  function ci(l, t) {
    if ((l.tag === 5 || l.tag === 27 || l.tag === 6) && l.alternate === null && t !== null)
      for (var u = 0; u < t.length; u++)
        N0(
          l.stateNode,
          t[u]
        );
  }
  function yr(l) {
    for (var t = l.return; t !== null && (Sf(t) && N0(l.stateNode, t.stateNode), !gf(t)); )
      t = t.return;
  }
  function La(l) {
    for (var t = l.return; t !== null && (Sf(t) && Jm(l.stateNode, t.stateNode), !gf(t)); )
      t = t.return;
  }
  function gf(l) {
    return l.tag === 5 || l.tag === 3 || l.tag === 27;
  }
  function Sf(l) {
    return l && l.tag === 7 && l.stateNode !== null;
  }
  function bf(l) {
    var t = l.type, u = l.memoizedProps, e = l.stateNode;
    try {
      l: switch (t) {
        case "button":
        case "input":
        case "select":
        case "textarea":
          u.autoFocus && e.focus();
          break l;
        case "img":
          u.src ? e.src = u.src : u.srcSet && (e.srcset = u.srcSet);
      }
    } catch (a) {
      vl(l, l.return, a);
    }
  }
  function Tf(l, t, u) {
    try {
      var e = l.stateNode;
      Dm(e, l.type, u, t), e[ut] = t;
    } catch (a) {
      vl(l, l.return, a);
    }
  }
  function mr(l) {
    return l.tag === 5 || l.tag === 3 || l.tag === 26 || l.tag === 27 && Vu(l.type) || l.tag === 4;
  }
  function Ef(l) {
    l: for (; ; ) {
      for (; l.sibling === null; ) {
        if (l.return === null || mr(l.return)) return null;
        l = l.return;
      }
      for (l.sibling.return = l.return, l = l.sibling; l.tag !== 5 && l.tag !== 6 && l.tag !== 18; ) {
        if (l.tag === 27 && Vu(l.type) || l.flags & 2 || l.child === null || l.tag === 4) continue l;
        l.child.return = l, l = l.child;
      }
      if (!(l.flags & 2)) return l.stateNode;
    }
  }
  function _f(l, t, u, e) {
    var a = l.tag;
    if (a === 5 || a === 6)
      a = l.stateNode, t ? (u.nodeType === 9 ? u.body : u.nodeName === "HTML" ? u.ownerDocument.body : u).insertBefore(a, t) : (t = u.nodeType === 9 ? u.body : u.nodeName === "HTML" ? u.ownerDocument.body : u, t.appendChild(a), u = u._reactRootContainer, u != null || t.onclick !== null || (t.onclick = Vt)), ci(l, e), nl = !0;
    else if (a !== 4 && (a === 27 && (ci(l, e), e = null, Vu(l.type) && (u = l.stateNode, t = null)), l = l.child, l !== null))
      for (_f(
        l,
        t,
        u,
        e
      ), l = l.sibling; l !== null; )
        _f(
          l,
          t,
          u,
          e
        ), l = l.sibling;
  }
  function fi(l, t, u, e) {
    var a = l.tag;
    if (a === 5 || a === 6)
      a = l.stateNode, t ? u.insertBefore(a, t) : u.appendChild(a), ci(l, e), nl = !0;
    else if (a !== 4 && (a === 27 && (ci(l, e), e = null, Vu(l.type) && (u = l.stateNode)), l = l.child, l !== null))
      for (fi(
        l,
        t,
        u,
        e
      ), l = l.sibling; l !== null; )
        fi(
          l,
          t,
          u,
          e
        ), l = l.sibling;
  }
  function hr(l) {
    var t = l.stateNode, u = l.memoizedProps;
    try {
      for (var e = l.type, a = t.attributes; a.length; )
        t.removeAttributeNode(a[0]);
      wl(t, e, u), t[Vl] = l, t[ut] = u;
    } catch (n) {
      vl(l, l.return, n);
    }
  }
  var oi = !1, ht = null;
  function gr(l) {
    (l.tag === 30 || (l.subtreeFlags & 33554432) !== 0) && (oi = !0);
  }
  var Jt = null;
  function Sr() {
    var l = Jt;
    return Jt = null, l;
  }
  var at = 0;
  function Ke(l, t, u, e, a) {
    return at = 0, br(
      l.child,
      t,
      u,
      e,
      a
    );
  }
  function br(l, t, u, e, a) {
    for (var n = !1; l !== null; ) {
      if (l.tag === 5) {
        var i = l.stateNode;
        if (e !== null) {
          var c = no(i);
          e.push(c), c.view && (n = !0);
        } else
          n || no(i).view && (n = !0);
        oi = !0, S0(
          i,
          at === 0 ? t : t + "_" + at,
          u
        ), at++;
      } else (l.tag !== 22 || l.memoizedState === null) && (l.tag === 30 && a || br(
        l.child,
        t,
        u,
        e,
        a
      ) && (n = !0));
      l = l.sibling;
    }
    return n;
  }
  function wt(l, t) {
    for (; l !== null; )
      l.tag === 5 ? b0(l.stateNode, l.memoizedProps) : (l.tag !== 22 || l.memoizedState === null) && (l.tag === 30 && t || wt(
        l.child,
        t
      )), l = l.sibling;
  }
  function si(l) {
    if ((l.subtreeFlags & 18874368) !== 0)
      for (l = l.child; l !== null; ) {
        if ((l.tag !== 22 || l.memoizedState === null) && (si(l), l.tag === 30 && (l.flags & 18874368) !== 0 && l.stateNode.paired)) {
          var t = l.memoizedProps;
          if (t.name == null || t.name === "auto")
            throw Error(r(544));
          var u = t.name;
          t = cu(t.default, t.share), t !== "none" && (Ke(
            l,
            u,
            t,
            null,
            !1
          ) || wt(l.child, !1));
        }
        l = l.sibling;
      }
  }
  function Af(l, t) {
    if (l.tag === 30) {
      var u = l.stateNode, e = l.memoizedProps, a = iu(e, u), n = cu(
        e.default,
        u.paired ? e.share : e.enter
      );
      n !== "none" ? Ke(l, a, n, null, !1) ? (si(l), u.paired || t || Pe(l, e.onEnter)) : wt(l.child, !1) : si(l);
    } else if ((l.subtreeFlags & 33554432) !== 0)
      for (l = l.child; l !== null; )
        Af(l, t), l = l.sibling;
    else si(l);
  }
  function zf(l) {
    if (ht !== null && ht.size !== 0) {
      var t = ht;
      if ((l.subtreeFlags & 18874368) !== 0)
        for (l = l.child; l !== null; ) {
          if (l.tag !== 22 || l.memoizedState === null) {
            if (l.tag === 30 && (l.flags & 18874368) !== 0) {
              var u = l.memoizedProps, e = u.name;
              if (e != null && e !== "auto") {
                var a = t.get(e);
                if (a !== void 0) {
                  var n = cu(
                    u.default,
                    u.share
                  );
                  if (n !== "none" && (Ke(
                    l,
                    e,
                    n,
                    null,
                    !1
                  ) ? (n = l.stateNode, a.paired = n, n.paired = a, Pe(l, u.onShare)) : wt(l.child, !1)), t.delete(e), t.size === 0) break;
                }
              }
            }
            zf(l);
          }
          l = l.sibling;
        }
    }
  }
  function Of(l) {
    if (l.tag === 30) {
      var t = l.memoizedProps, u = iu(t, l.stateNode), e = ht !== null ? ht.get(u) : void 0, a = cu(
        t.default,
        e !== void 0 ? t.share : t.exit
      );
      a !== "none" && (Ke(l, u, a, null, !1) ? e !== void 0 ? (a = l.stateNode, e.paired = a, a.paired = e, ht.delete(u), Pe(l, t.onShare)) : Pe(l, t.onExit) : wt(l.child, !1)), ht !== null && zf(l);
    } else if ((l.subtreeFlags & 33554432) !== 0)
      for (l = l.child; l !== null; )
        Of(l), l = l.sibling;
    else
      ht !== null && zf(l);
  }
  function Tr(l) {
    for (l = l.child; l !== null; ) {
      if (l.tag === 30) {
        var t = l.memoizedProps, u = iu(t, l.stateNode);
        t = cu(t.default, t.update), l.flags &= -5, t !== "none" && Ke(
          l,
          u,
          t,
          l.memoizedState = [],
          !1
        );
      } else
        (l.subtreeFlags & 33554432) !== 0 && Tr(l);
      l = l.sibling;
    }
  }
  function Nf(l) {
    if ((l.subtreeFlags & 18874368) !== 0)
      for (l = l.child; l !== null; ) {
        if (l.tag !== 22 || l.memoizedState === null) {
          if (l.tag === 30 && (l.flags & 18874368) !== 0) {
            var t = l.stateNode;
            t.paired !== null && (t.paired = null, wt(l.child, !1));
          }
          Nf(l);
        }
        l = l.sibling;
      }
  }
  function di(l) {
    if (l.tag === 30)
      l.stateNode.paired = null, wt(l.child, !1), Nf(l);
    else if ((l.subtreeFlags & 33554432) !== 0)
      for (l = l.child; l !== null; )
        di(l), l = l.sibling;
    else Nf(l);
  }
  function Er(l) {
    for (l = l.child; l !== null; )
      l.tag === 30 ? wt(l.child, !1) : (l.subtreeFlags & 33554432) !== 0 && Er(l), l = l.sibling;
  }
  function Df(l, t, u, e, a, n, i) {
    for (var c = !1; t !== null; ) {
      if (t.tag === 5) {
        var f = t.stateNode;
        if (n !== null && at < n.length) {
          var y = n[at], S = no(f);
          (y.view || S.view) && (c = !0);
          var E;
          if (E = (l.flags & 4) === 0)
            if (S.clip) E = !0;
            else {
              E = y.rect;
              var d = S.rect;
              E = E.y !== d.y || E.x !== d.x || E.height !== d.height || E.width !== d.width;
            }
          E && (l.flags |= 4), S.abs ? S = !y.abs : (y = y.rect, S = S.rect, S = y.height !== S.height || y.width !== S.width), S && (l.flags |= 32);
        } else l.flags |= 32;
        (l.flags & 4) !== 0 && S0(
          f,
          at === 0 ? u : u + "_" + at,
          a
        ), c && (l.flags & 4) !== 0 || (Jt === null && (Jt = []), Jt.push(
          f,
          at === 0 ? e : e + "_" + at,
          t.memoizedProps
        )), at++;
      } else (t.tag !== 22 || t.memoizedState === null) && (t.tag === 30 && i ? l.flags |= t.flags & 32 : Df(
        l,
        t.child,
        u,
        e,
        a,
        n,
        i
      ) && (c = !0));
      t = t.sibling;
    }
    return c;
  }
  function _r(l, t) {
    for (l = l.child; l !== null; ) {
      if (l.tag === 30) {
        var u = l.memoizedProps, e = l.stateNode, a = iu(u, e), n = cu(u.default, u.update), i;
        i = l.memoizedState, l.memoizedState = null, e = l;
        var c = l.child;
        at = 0, a = Df(
          e,
          c,
          a,
          a,
          n,
          i,
          !1
        ), (l.flags & 4) !== 0 && a && Pe(l, u.onUpdate);
      } else
        (l.subtreeFlags & 33554432) !== 0 && _r(l);
      l = l.sibling;
    }
  }
  var Gl = !1, dl = !1, Ft = !1, Cf = !1, Ar = typeof WeakSet == "function" ? WeakSet : Set, Xl = null, $t = !1, Za = !1, ri = !1, Uf = !1;
  function um(l, t, u) {
    if (l = l.containerInfo, lo = oa, l = Ds(l), yc(l)) {
      if ("selectionStart" in l)
        var e = {
          start: l.selectionStart,
          end: l.selectionEnd
        };
      else
        l: {
          e = (e = l.ownerDocument) && e.defaultView || window;
          var a = e.getSelection && e.getSelection();
          if (a && a.rangeCount !== 0) {
            e = a.anchorNode;
            var n = a.anchorOffset, i = a.focusNode;
            a = a.focusOffset;
            try {
              e.nodeType, i.nodeType;
            } catch {
              e = null;
              break l;
            }
            var c = 0, f = -1, y = -1, S = 0, E = 0, d = l, h = null;
            t: for (; ; ) {
              for (var N; d !== e || n !== 0 && d.nodeType !== 3 || (f = c + n), d !== i || a !== 0 && d.nodeType !== 3 || (y = c + a), d.nodeType === 3 && (c += d.nodeValue.length), (N = d.firstChild) !== null; )
                h = d, d = N;
              for (; ; ) {
                if (d === l) break t;
                if (h === e && ++S === n && (f = c), h === i && ++E === a && (y = c), (N = d.nextSibling) !== null) break;
                d = h, h = d.parentNode;
              }
              d = N;
            }
            e = f === -1 || y === -1 ? null : { start: f, end: y };
          } else e = null;
        }
      e = e || { start: 0, end: 0 };
    } else e = null;
    for (to = { focusedElem: l, selectionRange: e }, oa = !1, u = (u & 335544064) === u, Xl = t, t = u ? 9270 : 1024; Xl !== null; ) {
      if (l = Xl, u && (e = l.deletions, e !== null))
        for (n = 0; n < e.length; n++)
          u && Of(e[n]);
      if (l.alternate === null && (l.flags & 2) !== 0)
        u && gr(l), vi(u);
      else {
        if (l.tag === 22) {
          if (e = l.alternate, l.memoizedState !== null) {
            e !== null && e.memoizedState === null && u && Of(e), vi(u);
            continue;
          } else if (e !== null && e.memoizedState !== null) {
            u && gr(l), vi(u);
            continue;
          }
        }
        e = l.child, (l.subtreeFlags & t) !== 0 && e !== null ? (e.return = l, Xl = e) : (u && Tr(l), vi(u));
      }
    }
    ht = null;
  }
  function vi(l) {
    for (; Xl !== null; ) {
      var t = Xl, u = l, e = t.alternate, a = t.flags;
      switch (t.tag) {
        case 0:
        case 11:
        case 15:
          break;
        case 1:
          if ((a & 1024) !== 0 && e !== null) {
            u = void 0, a = e.memoizedProps, e = e.memoizedState;
            var n = t.stateNode;
            try {
              var i = ve(
                t.type,
                a
              );
              u = n.getSnapshotBeforeUpdate(
                i,
                e
              ), n.__reactInternalSnapshotBeforeUpdate = u;
            } catch (c) {
              vl(t, t.return, c);
            }
          }
          break;
        case 3:
          if ((a & 1024) !== 0) {
            if (e = t.stateNode.containerInfo, u = e.nodeType, u === 9)
              fo(e);
            else if (u === 1)
              switch (e.nodeName) {
                case "HEAD":
                case "HTML":
                case "BODY":
                  fo(e);
                  break;
                default:
                  e.textContent = "";
              }
          }
          break;
        case 5:
        case 26:
        case 27:
        case 6:
        case 4:
        case 17:
          break;
        case 30:
          u && e !== null && (u = iu(
            e.memoizedProps,
            e.stateNode
          ), a = t.memoizedProps, a = cu(a.default, a.update), a !== "none" && Ke(
            e,
            u,
            a,
            e.memoizedState = [],
            !0
          ));
          break;
        default:
          if ((a & 1024) !== 0) throw Error(r(163));
      }
      if (e = t.sibling, e !== null) {
        e.return = t.return, Xl = e;
        break;
      }
      Xl = t.return;
    }
  }
  function zr(l, t, u) {
    var e = u.flags;
    switch (u.tag) {
      case 0:
      case 11:
      case 15:
        Wt(l, u), e & 4 && Va(5, u);
        break;
      case 1:
        if (Wt(l, u), e & 4)
          if (l = u.stateNode, t === null)
            try {
              l.componentDidMount();
            } catch (i) {
              vl(u, u.return, i);
            }
          else {
            var a = ve(
              u.type,
              t.memoizedProps
            );
            t = t.memoizedState;
            try {
              l.componentDidUpdate(
                a,
                t,
                l.__reactInternalSnapshotBeforeUpdate
              );
            } catch (i) {
              vl(
                u,
                u.return,
                i
              );
            }
          }
        e & 64 && rr(u), e & 512 && Kt(u, u.return);
        break;
      case 3:
        if (Wt(l, u), e & 64 && (l = u.updateQueue, l !== null)) {
          if (t = null, u.child !== null)
            switch (u.child.tag) {
              case 27:
              case 5:
                t = u.child.stateNode;
                break;
              case 1:
                t = u.child.stateNode;
            }
          try {
            td(l, t);
          } catch (i) {
            vl(u, u.return, i);
          }
        }
        break;
      case 27:
        t === null && e & 4 && hr(u);
      case 26:
      case 5:
        Wt(l, u), t === null && e & 4 && bf(u), e & 512 && Kt(u, u.return);
        break;
      case 12:
        Wt(l, u);
        break;
      case 31:
        Wt(l, u), e & 4 && Cr(l, u);
        break;
      case 13:
        Wt(l, u), e & 4 && Ur(l, u), e & 64 && (l = u.memoizedState, l !== null && (l = l.dehydrated, l !== null && (u = ym.bind(
          null,
          u
        ), $m(l, u))));
        break;
      case 22:
        if (e = u.memoizedState !== null || Gl, !e) {
          var n = t !== null && t.memoizedState !== null || dl;
          t = Gl, a = dl, Gl = e, (dl = n) && !a ? (e = 2, (u.subtreeFlags & 8772) !== 0 && (e |= 1), qt(
            l,
            u,
            e
          )) : Wt(l, u), Gl = t, dl = a;
        }
        break;
      case 30:
        Wt(l, u), e & 512 && Kt(u, u.return);
        break;
      case 7:
        e & 512 && Kt(u, u.return);
      default:
        Wt(l, u);
    }
  }
  function Mf(l, t) {
    for (l = l.child; l !== null; )
      Or(l, t), l = l.sibling;
  }
  function Or(l, t) {
    switch (l.tag) {
      case 5:
      case 26:
        try {
          var u = l.stateNode;
          if (t) {
            var e = u.style;
            typeof e.setProperty == "function" ? e.setProperty("display", "none", "important") : e.display = "none";
          } else {
            var a = l.stateNode, n = l.memoizedProps.style, i = n != null && n.hasOwnProperty("display") ? n.display : null;
            a.style.display = i == null || typeof i == "boolean" ? "" : ("" + i).trim();
          }
        } catch (f) {
          vl(l, l.return, f);
        }
        pf(l, t);
        break;
      case 6:
        try {
          l.stateNode.nodeValue = t ? "" : l.memoizedProps, nl = !0;
        } catch (f) {
          vl(l, l.return, f);
        }
        break;
      case 18:
        try {
          var c = l.stateNode;
          t ? g0(c, !0) : g0(l.stateNode, !1);
        } catch (f) {
          vl(l, l.return, f);
        }
        break;
      case 22:
      case 23:
        l.memoizedState === null && Mf(l, t);
        break;
      default:
        Mf(l, t);
    }
  }
  function pf(l, t) {
    if (l.subtreeFlags & 67108864)
      for (l = l.child; l !== null; ) {
        l: {
          var u = l, e = t;
          switch (u.tag) {
            case 4:
              Or(u, e);
              break l;
            case 22:
              u.memoizedState === null && pf(u, e);
              break l;
            default:
              pf(u, e);
          }
        }
        l = l.sibling;
      }
  }
  function Nr(l) {
    var t = l.alternate;
    t !== null && (l.alternate = null, Nr(t)), l.child = null, l.deletions = null, l.sibling = null, l.tag === 5 && (t = l.stateNode, t !== null && Sn(t)), l.stateNode = null, l.return = null, l.dependencies = null, l.memoizedProps = null, l.memoizedState = null, l.pendingProps = null, l.stateNode = null, l.updateQueue = null;
  }
  var Al = null, nt = !1;
  function jt(l, t, u) {
    for (u = u.child; u !== null; )
      Dr(l, t, u), u = u.sibling;
  }
  function Dr(l, t, u) {
    if (dt && typeof dt.onCommitFiberUnmount == "function")
      try {
        dt.onCommitFiberUnmount(va, u);
      } catch {
      }
    switch (u.tag) {
      case 26:
        dl || Jl(u, t), jt(
          l,
          t,
          u
        ), u.memoizedState ? u.memoizedState.count-- : u.stateNode && !dl && (u = u.stateNode, u.parentNode.removeChild(u));
        break;
      case 27:
        dl || Jl(u, t), La(u);
        var e = Al, a = nt;
        Vu(u.type) && (Al = u.stateNode, nt = !1), jt(
          l,
          t,
          u
        ), p0(
          u.stateNode,
          u.type,
          u.memoizedProps
        ), Al = e, nt = a;
        break;
      case 5:
        dl || Jl(u, t), La(u);
      case 6:
        if (u.tag === 6 && La(u), e = Al, a = nt, Al = null, jt(
          l,
          t,
          u
        ), Al = e, nt = a, Al !== null)
          if (nt)
            try {
              (Al.nodeType === 9 ? Al.body : Al.nodeName === "HTML" ? Al.ownerDocument.body : Al).removeChild(u.stateNode), nl = !0;
            } catch (n) {
              vl(
                u,
                t,
                n
              );
            }
          else
            try {
              Al.removeChild(u.stateNode), nl = !0;
            } catch (n) {
              vl(
                u,
                t,
                n
              );
            }
        break;
      case 18:
        Al !== null && (nt ? (l = Al, h0(
          l.nodeType === 9 ? l.body : l.nodeName === "HTML" ? l.ownerDocument.body : l,
          u.stateNode
        ), sa(l)) : h0(Al, u.stateNode));
        break;
      case 4:
        e = Al, a = nt, Al = u.stateNode.containerInfo, nt = !0, jt(
          l,
          t,
          u
        ), Al = e, nt = a;
        break;
      case 0:
      case 11:
      case 14:
      case 15:
        Yu(2, u, t), dl || Yu(4, u, t), jt(
          l,
          t,
          u
        );
        break;
      case 1:
        dl || (Jl(u, t), e = u.stateNode, typeof e.componentWillUnmount == "function" && vr(
          u,
          t,
          e
        )), jt(
          l,
          t,
          u
        );
        break;
      case 21:
        jt(
          l,
          t,
          u
        );
        break;
      case 22:
        dl = (e = dl) || u.memoizedState !== null, jt(
          l,
          t,
          u
        ), dl = e;
        break;
      case 30:
        Jl(u, t), jt(
          l,
          t,
          u
        );
        break;
      case 7:
        dl || Jl(u, t), jt(
          l,
          t,
          u
        );
        break;
      default:
        jt(
          l,
          t,
          u
        );
    }
  }
  function Cr(l, t) {
    if (t.memoizedState === null && (l = t.alternate, l !== null && (l = l.memoizedState, l !== null))) {
      l = l.dehydrated;
      try {
        sa(l);
      } catch (u) {
        vl(t, t.return, u);
      }
    }
  }
  function Ur(l, t) {
    if (t.memoizedState === null && (l = t.alternate, l !== null && (l = l.memoizedState, l !== null && (l = l.dehydrated, l !== null))))
      try {
        sa(l);
      } catch (u) {
        vl(t, t.return, u);
      }
  }
  function em(l) {
    switch (l.tag) {
      case 31:
      case 13:
      case 19:
        var t = l.stateNode;
        return t === null && (t = l.stateNode = new Ar()), t;
      case 22:
        return l = l.stateNode, t = l._retryCache, t === null && (t = l._retryCache = new Ar()), t;
      default:
        throw Error(r(435, l.tag));
    }
  }
  function yi(l, t) {
    var u = em(l);
    t.forEach(function(e) {
      if (!u.has(e)) {
        u.add(e);
        var a = mm.bind(null, l, e);
        e.then(a, a);
      }
    });
  }
  function lt(l, t, u) {
    var e = t.deletions;
    if (e !== null)
      for (var a = 0; a < e.length; a++) {
        var n = e[a], i = l, c = t, f = c;
        l: for (; f !== null; ) {
          switch (f.tag) {
            case 27:
              if (Vu(f.type)) {
                Al = f.stateNode, nt = !1;
                break l;
              }
              break;
            case 5:
              Al = f.stateNode, nt = !1;
              break l;
            case 3:
            case 4:
              Al = f.stateNode.containerInfo, nt = !0;
              break l;
          }
          f = f.return;
        }
        if (Al === null) throw Error(r(160));
        Dr(i, c, n), Al = null, nt = !1, i = n.alternate, i !== null && (i.return = null), n.return = null;
      }
    if (t.subtreeFlags & 13886)
      for (t = t.child; t !== null; )
        Mr(t, l, u), t = t.sibling;
  }
  var Yt = null;
  function Mr(l, t, u) {
    var e = l.alternate, a = l.flags;
    switch (l.tag) {
      case 0:
      case 11:
      case 14:
      case 15:
        if (a & 4 && (e = l.updateQueue, e = e !== null ? e.events : null, e !== null))
          for (var n = 0; n < e.length; n++) {
            var i = e[n];
            i.ref.impl = i.nextImpl;
          }
        lt(t, l, u), tt(l), a & 4 && (Yu(3, l, l.return), Va(3, l), Yu(5, l, l.return));
        break;
      case 1:
        lt(t, l, u), tt(l), a & 512 && (dl || e === null || Jl(e, e.return)), a & 64 && Gl && (l = l.updateQueue, l !== null && (t = l.callbacks, t !== null && (u = l.shared.hiddenCallbacks, l.shared.hiddenCallbacks = u === null ? t : u.concat(t))));
        break;
      case 26:
        if (n = Yt, lt(t, l, u), tt(l), a & 512 && (dl || e === null || Jl(e, e.return)), a & 4)
          if (a = e !== null ? e.memoizedState : null, u = l.memoizedState, e === null)
            if (u === null)
              if (l.stateNode === null)
                if (Gl)
                  l.stateNode = v0(
                    l.type,
                    l.memoizedProps,
                    t.containerInfo,
                    l
                  );
                else {
                  l: {
                    t = l.type, u = l.memoizedProps, a = n.ownerDocument || n;
                    t: switch (t) {
                      case "title":
                        e = a.getElementsByTagName("title")[0], (!e || e[ha] || e[Vl] || e.namespaceURI === "http://www.w3.org/2000/svg" || e.hasAttribute("itemprop")) && (e = a.createElement(t), a.head.insertBefore(
                          e,
                          a.querySelector("head > title")
                        )), wl(e, t, u), e[Vl] = l, Bl(e), t = e;
                        break l;
                      case "link":
                        if (n = B0(
                          "link",
                          "href",
                          a
                        ).get(t + (u.href || ""))) {
                          for (i = 0; i < n.length; i++)
                            if (e = n[i], e.getAttribute("href") === (u.href == null || u.href === "" ? null : u.href) && e.getAttribute("rel") === (u.rel == null ? null : u.rel) && e.getAttribute("title") === (u.title == null ? null : u.title) && e.getAttribute("crossorigin") === (u.crossOrigin == null ? null : u.crossOrigin)) {
                              n.splice(i, 1);
                              break t;
                            }
                        }
                        e = a.createElement(t), wl(e, t, u), a.head.appendChild(e);
                        break;
                      case "meta":
                        if (n = B0(
                          "meta",
                          "content",
                          a
                        ).get(t + (u.content || ""))) {
                          for (i = 0; i < n.length; i++)
                            if (e = n[i], e.getAttribute("content") === (u.content == null ? null : "" + u.content) && e.getAttribute("name") === (u.name == null ? null : u.name) && e.getAttribute("property") === (u.property == null ? null : u.property) && e.getAttribute("http-equiv") === (u.httpEquiv == null ? null : u.httpEquiv) && e.getAttribute("charset") === (u.charSet == null ? null : u.charSet)) {
                              n.splice(i, 1);
                              break t;
                            }
                        }
                        e = a.createElement(t), wl(e, t, u), a.head.appendChild(e);
                        break;
                      default:
                        throw Error(r(468, t));
                    }
                    e[Vl] = l, Bl(e), t = e;
                  }
                  l.stateNode = t;
                }
              else
                Gl || ho(n, l.type, l.stateNode);
            else
              l.stateNode = q0(
                n,
                u,
                l.memoizedProps
              );
          else
            a !== u ? (a === null ? (t = e.stateNode, t === null || dl || t.parentNode.removeChild(t)) : a.count--, u === null ? Gl || ho(n, l.type, l.stateNode) : q0(n, u, l.memoizedProps)) : u === null && l.stateNode !== null && Tf(
              l,
              l.memoizedProps,
              e.memoizedProps
            );
        break;
      case 27:
        lt(t, l, u), tt(l), a & 512 && (dl || e === null || Jl(e, e.return)), e !== null && a & 4 && Tf(
          l,
          l.memoizedProps,
          e.memoizedProps
        );
        break;
      case 5:
        if (n = Ft, Ft = !1, lt(t, l, u), Ft = n, tt(l), a & 512 && (dl || e === null || Jl(e, e.return)), l.flags & 32) {
          t = l.stateNode;
          try {
            De(t, ""), nl = !0;
          } catch (S) {
            vl(l, l.return, S);
          }
        }
        a & 4 && l.stateNode != null && (t = l.memoizedProps, Tf(
          l,
          t,
          e !== null ? e.memoizedProps : t
        )), a & 1024 && (Cf = !0);
        break;
      case 6:
        if (lt(t, l, u), tt(l), a & 4) {
          if (l.stateNode === null)
            throw Error(r(162));
          t = l.memoizedProps, u = l.stateNode;
          try {
            u.nodeValue = t, nl = !0;
          } catch (S) {
            vl(l, l.return, S);
          }
        }
        break;
      case 3:
        if (nl = !1, Ui = null, n = Yt, Yt = Pa(t.containerInfo), lt(t, l, u), Yt = n, tt(l), a & 4 && e !== null && e.memoizedState.isDehydrated)
          try {
            sa(t.containerInfo);
          } catch (S) {
            vl(l, l.return, S);
          }
        Cf && (Cf = !1, pr(l)), nl = !1;
        break;
      case 4:
        a = Ft, Ft = Gl, e = Io(), n = Yt, Yt = Pa(
          l.stateNode.containerInfo
        ), lt(t, l, u), tt(l), Yt = n, nl && Za && (ri = !0), nl = e, Ft = a;
        break;
      case 12:
        lt(t, l, u), tt(l);
        break;
      case 31:
        lt(t, l, u), tt(l), a & 4 && (t = l.updateQueue, t !== null && (l.updateQueue = null, yi(l, t)));
        break;
      case 13:
        lt(t, l, u), tt(l), l.child.flags & 8192 && l.memoizedState !== null != (e !== null && e.memoizedState !== null) && (gi = st()), a & 4 && (t = l.updateQueue, t !== null && (l.updateQueue = null, yi(l, t)));
        break;
      case 22:
        n = l.memoizedState !== null, i = e !== null && e.memoizedState !== null;
        var c = Gl, f = dl, y = Ft;
        Gl = c || n, Ft = y || n, dl = f || i, lt(t, l, u), dl = f, Ft = y, Gl = c, tt(l), a & 8192 && (t = l.stateNode, t._visibility = n ? t._visibility & -2 : t._visibility | 1, !n || e === null || i || Gl || dl || (t = i || dl, u = Gl, e = dl, Gl = n || Gl, dl = t, qu(l, 2), Gl = u, dl = e), !n && Ft || Mf(l, n)), a & 4 && (t = l.updateQueue, t !== null && (u = t.retryQueue, u !== null && (t.retryQueue = null, yi(l, u))));
        break;
      case 19:
        lt(t, l, u), tt(l), a & 4 && (t = l.updateQueue, t !== null && (l.updateQueue = null, yi(l, t)));
        break;
      case 30:
        a & 512 && (dl || e === null || Jl(e, e.return)), a = Io(), n = Za, i = (u & 335544064) === u, c = l.memoizedProps, Za = i && cu(
          c.default,
          c.update
        ) !== "none", lt(t, l, u), tt(l), i && e !== null && nl && (l.flags |= 4), Za = n, nl = a;
        break;
      case 21:
        break;
      case 7:
        a & 512 && (dl || e === null || Jl(e, e.return)), e && e.stateNode !== null && (e.stateNode._fragmentFiber = l);
      default:
        lt(t, l, u), tt(l);
    }
  }
  function tt(l) {
    var t = l.flags;
    if (t & 2) {
      try {
        for (var u, e = l.return; e !== null; ) {
          if (mr(e)) {
            u = e;
            break;
          }
          e = e.return;
        }
        e = null;
        for (var a = l.return; a !== null; ) {
          if (Sf(a)) {
            var n = a.stateNode;
            e === null ? e = [n] : e.push(n);
          }
          if (gf(a)) break;
          a = a.return;
        }
        var i = e;
        if (u == null) throw Error(r(160));
        switch (u.tag) {
          case 27:
            var c = u.stateNode, f = Ef(l);
            fi(
              l,
              f,
              c,
              i
            );
            break;
          case 5:
            var y = u.stateNode;
            u.flags & 32 && (De(y, ""), u.flags &= -33);
            var S = Ef(l);
            fi(
              l,
              S,
              y,
              i
            );
            break;
          case 3:
          case 4:
            var E = u.stateNode.containerInfo, d = Ef(l);
            _f(
              l,
              d,
              E,
              i
            );
            break;
          default:
            throw Error(r(161));
        }
      } catch (h) {
        vl(l, l.return, h);
      }
      l.flags &= -3;
    }
    t & 4096 && (l.flags &= -4097);
  }
  function pr(l) {
    if (l.subtreeFlags & 1024)
      for (l = l.child; l !== null; ) {
        var t = l;
        pr(t), t.tag === 5 && t.flags & 1024 && (t = t.stateNode, oa = !0, t.reset(), oa = !1), l = l.sibling;
      }
  }
  function Je(l, t) {
    if (t.subtreeFlags & 9270)
      for (t = t.child; t !== null; )
        Rr(t, l), t = t.sibling;
    else _r(t);
  }
  function Rr(l, t) {
    var u = l.alternate;
    if (u === null) Af(l, !1);
    else
      switch (l.tag) {
        case 3:
          if (Uf = $t = !1, Sr(), Je(t, l), !$t && !ri) {
            if (l = Jt, l !== null)
              for (var e = 0; e < l.length; e += 3) {
                u = l[e];
                var a = l[e + 1];
                b0(u, l[e + 2]), u = u.ownerDocument.documentElement, u !== null && u.animate(
                  { opacity: [0, 0], pointerEvents: ["none", "none"] },
                  {
                    duration: 0,
                    fill: "forwards",
                    pseudoElement: "::view-transition-group(" + a + ")"
                  }
                );
              }
            l = t.containerInfo, l = l.nodeType === 9 ? l.documentElement : l.ownerDocument.documentElement, l !== null && l.style.viewTransitionName === "" && (l.style.viewTransitionName = "none", l.animate(
              { opacity: [0, 0], pointerEvents: ["none", "none"] },
              {
                duration: 0,
                fill: "forwards",
                pseudoElement: "::view-transition-group(root)"
              }
            ), l.animate(
              { width: [0, 0], height: [0, 0] },
              {
                duration: 0,
                fill: "forwards",
                pseudoElement: "::view-transition"
              }
            )), Uf = !0;
          }
          Jt = null;
          break;
        case 5:
          Je(t, l);
          break;
        case 4:
          e = $t, $t = !1, Je(t, l), $t && (ri = !0), $t = e;
          break;
        case 22:
          l.memoizedState === null && (u.memoizedState !== null ? Af(l, !1) : Je(t, l));
          break;
        case 30:
          e = $t, a = Sr(), $t = !1, Je(t, l), $t && (l.flags |= 4);
          var n = l.memoizedProps, i = l.stateNode;
          t = iu(n, i), i = iu(u.memoizedProps, i);
          var c = cu(n.default, n.update);
          c === "none" ? t = !1 : (n = u.memoizedState, u.memoizedState = null, u = l.child, at = 0, t = Df(
            l,
            u,
            t,
            i,
            c,
            n,
            !0
          ), at !== (n === null ? 0 : n.length) && (l.flags |= 32)), (l.flags & 4) !== 0 && t ? (Pe(
            l,
            l.memoizedProps.onUpdate
          ), Jt = a) : a !== null && (a.push.apply(a, Jt), Jt = a), $t = (l.flags & 32) !== 0 ? !0 : e;
          break;
        default:
          Je(t, l);
      }
  }
  function Wt(l, t) {
    if (t.subtreeFlags & 8772)
      for (t = t.child; t !== null; )
        zr(l, t.alternate, t), t = t.sibling;
  }
  function qu(l, t) {
    for (l = l.child; l !== null; ) {
      var u = l, e = t;
      switch (u.tag) {
        case 0:
        case 11:
        case 14:
        case 15:
          Yu(4, u, u.return), qu(
            u,
            e
          );
          break;
        case 1:
          Jl(u, u.return);
          var a = u.stateNode;
          typeof a.componentWillUnmount == "function" && vr(
            u,
            u.return,
            a
          ), qu(
            u,
            e
          );
          break;
        case 27:
          (e & 2) !== 0 && p0(
            u.stateNode,
            u.type,
            u.memoizedProps
          );
        case 5:
          Jl(u, u.return), u.tag !== 5 && u.tag !== 27 || La(u), qu(
            u,
            e
          );
          break;
        case 6:
          La(u);
          break;
        case 26:
          Jl(u, u.return), a = u.stateNode, u.memoizedState !== null || a === null || dl || a.parentNode.removeChild(a), qu(
            u,
            e
          );
          break;
        case 22:
          u.memoizedState === null && qu(
            u,
            e
          );
          break;
        case 30:
          Jl(u, u.return), qu(
            u,
            e
          );
          break;
        case 7:
          Jl(u, u.return);
        default:
          qu(
            u,
            e
          );
      }
      l = l.sibling;
    }
  }
  function qt(l, t, u) {
    for (u = (t.subtreeFlags & 8772) !== 0 ? u : u & -2, t = t.child; t !== null; ) {
      var e = t.alternate, a = l, n = t, i = n.flags, c = (u & 1) !== 0;
      switch (n.tag) {
        case 0:
        case 11:
        case 15:
          qt(
            a,
            n,
            u
          ), Va(4, n);
          break;
        case 1:
          if (qt(
            a,
            n,
            u
          ), e = n, a = e.stateNode, typeof a.componentDidMount == "function")
            try {
              a.componentDidMount();
            } catch (S) {
              vl(e, e.return, S);
            }
          if (e = n, a = e.updateQueue, a !== null) {
            var f = e.stateNode;
            try {
              var y = a.shared.hiddenCallbacks;
              if (y !== null)
                for (a.shared.hiddenCallbacks = null, a = 0; a < y.length; a++)
                  ld(y[a], f);
            } catch (S) {
              vl(e, e.return, S);
            }
          }
          c && i & 64 && rr(n), Kt(n, n.return);
          break;
        case 27:
          (u & 2) !== 0 && hr(n);
        case 5:
          n.tag !== 5 && n.tag !== 27 || yr(n), qt(
            a,
            n,
            u
          ), c && e === null && i & 4 && bf(n), Kt(n, n.return);
          break;
        case 6:
          yr(n);
          break;
        case 26:
          f = n.stateNode, n.memoizedState !== null || f === null || Gl || ho(
            Pa(f.ownerDocument),
            n.type,
            f
          ), qt(
            a,
            n,
            u
          ), c && e === null && i & 4 && bf(n), Kt(n, n.return);
          break;
        case 12:
          qt(
            a,
            n,
            u
          );
          break;
        case 31:
          qt(
            a,
            n,
            u
          ), c && i & 4 && Cr(a, n);
          break;
        case 13:
          qt(
            a,
            n,
            u
          ), c && i & 4 && Ur(a, n);
          break;
        case 22:
          n.memoizedState === null && qt(
            a,
            n,
            u
          ), Kt(n, n.return);
          break;
        case 30:
          qt(
            a,
            n,
            u
          ), Kt(n, n.return);
          break;
        case 7:
          Kt(n, n.return);
        default:
          qt(
            a,
            n,
            u
          );
      }
      t = t.sibling;
    }
  }
  function Rf(l, t) {
    var u = null;
    l !== null && l.memoizedState !== null && l.memoizedState.cachePool !== null && (u = l.memoizedState.cachePool.pool), l = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (l = t.memoizedState.cachePool.pool), l !== u && (l != null && l.refCount++, u != null && Ua(u));
  }
  function Hf(l, t) {
    l = null, t.alternate !== null && (l = t.alternate.memoizedState.cache), t = t.memoizedState.cache, t !== l && (t.refCount++, l != null && Ua(l));
  }
  function Ut(l, t, u, e) {
    var a = (u & 335544064) === u;
    if (t.subtreeFlags & (a ? 10262 : 10256))
      for (t = t.child; t !== null; )
        Hr(
          l,
          t,
          u,
          e
        ), t = t.sibling;
    else a && Er(t);
  }
  function Hr(l, t, u, e) {
    var a = (u & 335544064) === u;
    a && t.alternate === null && t.return !== null && t.return.alternate !== null && di(t);
    var n = t.flags;
    switch (t.tag) {
      case 0:
      case 11:
      case 15:
        Ut(
          l,
          t,
          u,
          e
        ), n & 2048 && Va(9, t);
        break;
      case 1:
        Ut(
          l,
          t,
          u,
          e
        );
        break;
      case 3:
        Ut(
          l,
          t,
          u,
          e
        ), a && Uf && (l = l.containerInfo, l = l.nodeType === 9 ? l.body : l.nodeName === "HTML" ? l.ownerDocument.body : l, l.style.viewTransitionName === "root" && (l.style.viewTransitionName = ""), l = l.ownerDocument.documentElement, l !== null && l.style.viewTransitionName === "none" && (l.style.viewTransitionName = "")), n & 2048 && (n = null, t.alternate !== null && (n = t.alternate.memoizedState.cache), t = t.memoizedState.cache, t !== n && (t.refCount++, n != null && Ua(n)));
        break;
      case 12:
        if (n & 2048) {
          Ut(
            l,
            t,
            u,
            e
          ), n = t.stateNode;
          try {
            var i = t.memoizedProps, c = i.id, f = i.onPostCommit;
            typeof f == "function" && f(
              c,
              t.alternate === null ? "mount" : "update",
              n.passiveEffectDuration,
              -0
            );
          } catch (y) {
            vl(t, t.return, y);
          }
        } else
          Ut(
            l,
            t,
            u,
            e
          );
        break;
      case 31:
        Ut(
          l,
          t,
          u,
          e
        );
        break;
      case 13:
        Ut(
          l,
          t,
          u,
          e
        );
        break;
      case 23:
        break;
      case 22:
        i = t.stateNode, c = t.alternate, t.memoizedState !== null ? (a && c !== null && c.memoizedState === null && di(c), i._visibility & 2 ? Ut(
          l,
          t,
          u,
          e
        ) : Ka(
          l,
          t
        )) : (a && c !== null && c.memoizedState !== null && di(t), i._visibility & 2 ? Ut(
          l,
          t,
          u,
          e
        ) : (i._visibility |= 2, we(
          l,
          t,
          u,
          e,
          (t.subtreeFlags & 10256) !== 0 || !1
        ))), n & 2048 && Rf(c, t);
        break;
      case 24:
        Ut(
          l,
          t,
          u,
          e
        ), n & 2048 && Hf(t.alternate, t);
        break;
      case 30:
        a && (n = t.alternate, n !== null && (wt(n.child, !0), wt(t.child, !0))), Ut(
          l,
          t,
          u,
          e
        );
        break;
      default:
        Ut(
          l,
          t,
          u,
          e
        );
    }
  }
  function we(l, t, u, e, a) {
    for (a = a && ((t.subtreeFlags & 10256) !== 0 || !1), t = t.child; t !== null; ) {
      var n = l, i = t, c = u, f = e, y = i.flags;
      switch (i.tag) {
        case 0:
        case 11:
        case 15:
          we(
            n,
            i,
            c,
            f,
            a
          ), Va(8, i);
          break;
        case 23:
          break;
        case 22:
          var S = i.stateNode;
          i.memoizedState !== null ? S._visibility & 2 ? we(
            n,
            i,
            c,
            f,
            a
          ) : Ka(
            n,
            i
          ) : (S._visibility |= 2, we(
            n,
            i,
            c,
            f,
            a
          )), a && y & 2048 && Rf(
            i.alternate,
            i
          );
          break;
        case 24:
          we(
            n,
            i,
            c,
            f,
            a
          ), a && y & 2048 && Hf(i.alternate, i);
          break;
        default:
          we(
            n,
            i,
            c,
            f,
            a
          );
      }
      t = t.sibling;
    }
  }
  function Ka(l, t) {
    if (t.subtreeFlags & 10256)
      for (t = t.child; t !== null; ) {
        var u = l, e = t, a = e.flags;
        switch (e.tag) {
          case 22:
            Ka(u, e), a & 2048 && Rf(
              e.alternate,
              e
            );
            break;
          case 24:
            Ka(u, e), a & 2048 && Hf(e.alternate, e);
            break;
          default:
            Ka(u, e);
        }
        t = t.sibling;
      }
  }
  var ye = 8192;
  function me(l, t, u) {
    if (l.subtreeFlags & ye)
      for (l = l.child; l !== null; )
        jr(
          l,
          t,
          u
        ), l = l.sibling;
  }
  function jr(l, t, u) {
    switch (l.tag) {
      case 26:
        me(
          l,
          t,
          u
        ), l.flags & ye && (l.memoizedState !== null ? oh(
          u,
          Yt,
          l.memoizedState,
          l.memoizedProps
        ) : (l = l.stateNode, (t & 335544128) === t && Q0(u, l)));
        break;
      case 5:
        me(
          l,
          t,
          u
        ), l.flags & ye && (l = l.stateNode, (t & 335544128) === t && Q0(u, l));
        break;
      case 3:
      case 4:
        var e = Yt;
        Yt = Pa(l.stateNode.containerInfo), me(
          l,
          t,
          u
        ), Yt = e;
        break;
      case 22:
        l.memoizedState === null && (e = l.alternate, e !== null && e.memoizedState !== null ? (e = ye, ye = 16777216, me(
          l,
          t,
          u
        ), ye = e) : me(
          l,
          t,
          u
        ));
        break;
      case 30:
        if ((l.flags & ye) !== 0 && (e = l.memoizedProps.name, e != null && e !== "auto")) {
          var a = l.stateNode;
          a.paired = null, ht === null && (ht = /* @__PURE__ */ new Map()), ht.set(e, a);
        }
        me(
          l,
          t,
          u
        );
        break;
      default:
        me(
          l,
          t,
          u
        );
    }
  }
  function Yr(l) {
    var t = l.alternate;
    if (t !== null && (l = t.child, l !== null)) {
      t.child = null;
      do
        t = l.sibling, l.sibling = null, l = t;
      while (l !== null);
    }
  }
  function Ja(l) {
    var t = l.deletions;
    if ((l.flags & 16) !== 0) {
      if (t !== null)
        for (var u = 0; u < t.length; u++) {
          var e = t[u];
          Xl = e, Br(
            e,
            l
          );
        }
      Yr(l);
    }
    if (l.subtreeFlags & 10256)
      for (l = l.child; l !== null; )
        qr(l), l = l.sibling;
  }
  function qr(l) {
    switch (l.tag) {
      case 0:
      case 11:
      case 15:
        Ja(l), l.flags & 2048 && Yu(9, l, l.return);
        break;
      case 3:
        Ja(l);
        break;
      case 12:
        Ja(l);
        break;
      case 22:
        var t = l.stateNode;
        l.memoizedState !== null && t._visibility & 2 && (l.return === null || l.return.tag !== 13) ? (t._visibility &= -3, mi(l)) : Ja(l);
        break;
      default:
        Ja(l);
    }
  }
  function mi(l) {
    var t = l.deletions;
    if ((l.flags & 16) !== 0) {
      if (t !== null)
        for (var u = 0; u < t.length; u++) {
          var e = t[u];
          Xl = e, Br(
            e,
            l
          );
        }
      Yr(l);
    }
    for (l = l.child; l !== null; ) {
      switch (t = l, t.tag) {
        case 0:
        case 11:
        case 15:
          Yu(8, t, t.return), mi(t);
          break;
        case 22:
          u = t.stateNode, u._visibility & 2 && (u._visibility &= -3, mi(t));
          break;
        default:
          mi(t);
      }
      l = l.sibling;
    }
  }
  function Br(l, t) {
    for (; Xl !== null; ) {
      var u = Xl;
      switch (u.tag) {
        case 0:
        case 11:
        case 15:
          Yu(8, u, t);
          break;
        case 23:
        case 22:
          if (u.memoizedState !== null && u.memoizedState.cachePool !== null) {
            var e = u.memoizedState.cachePool.pool;
            e != null && e.refCount++;
          }
          break;
        case 24:
          Ua(u.memoizedState.cache);
      }
      if (e = u.child, e !== null) e.return = u, Xl = e;
      else
        l: for (u = l; Xl !== null; ) {
          e = Xl;
          var a = e.sibling, n = e.return;
          if (Nr(e), e === u) {
            Xl = null;
            break l;
          }
          if (a !== null) {
            a.return = n, Xl = a;
            break l;
          }
          Xl = n;
        }
    }
  }
  var am = {
    getCacheForType: function(l) {
      var t = Ll(Ml), u = t.data.get(l);
      return u === void 0 && (u = l(), t.data.set(l, u)), u;
    },
    cacheSignal: function() {
      return Ll(Ml).controller.signal;
    }
  }, nm = typeof WeakMap == "function" ? WeakMap : Map, ol = 0, gl = null, I = null, P = 0, rl = 0, gt = null, Bu = !1, Fe = !1, jf = !1, hu = 0, Dl = 0, xu = 0, he = 0, hi = 0, St = 0, $e = 0, wa = null, it = null, Yf = !1, gi = 0, xr = 0, Si = 1 / 0, bi = null, Gu = null, Ol = 0, Bt = null, ge = null, It = 0, qf = 0, Bf = null, Gr = null, We = null, Ie = null, ke = null, Fa = 0, Ti = null;
  function bt() {
    return (ol & 2) !== 0 && P !== 0 ? P & -P : R.T !== null ? wf() : Vo();
  }
  function Xr() {
    if (St === 0)
      if ((P & 536870912) === 0 || $) {
        var l = yn;
        yn <<= 1, (yn & 3932160) === 0 && (yn = 262144), St = l;
      } else St = 536870912;
    return l = Zl.current, l !== null && (l.flags |= 32), St;
  }
  function Pe(l, t) {
    if (t != null) {
      var u = l.stateNode, e = u.ref;
      e === null && (e = u.ref = T0(
        iu(l.memoizedProps, u)
      )), Ie === null && (Ie = []), Ie.push(t.bind(null, e));
    }
  }
  function ct(l, t, u) {
    (l === gl && (rl === 2 || rl === 9) || l.cancelPendingCommit !== null) && (la(l, 0), Xu(
      l,
      P,
      St,
      !1
    )), ma(l, u), ((ol & 2) === 0 || l !== gl) && (l === gl && ((ol & 2) === 0 && (he |= u), Dl === 4 && Xu(
      l,
      P,
      St,
      !1
    )), kt(l));
  }
  function Qr(l, t, u) {
    if ((ol & 6) !== 0) throw Error(r(327));
    var e = !u && (t & 127) === 0 && (t & l.expiredLanes) === 0 || ya(l, t), a = e ? fm(l, t) : Gf(l, t, !0), n = e;
    do {
      if (a === 0) {
        Fe && !e && Xu(l, t, 0, !1);
        break;
      } else {
        if (u = l.current.alternate, n && !im(u)) {
          a = Gf(l, t, !1), n = !1;
          continue;
        }
        if (a === 2) {
          if (n = t, l.errorRecoveryDisabledLanes & n)
            var i = 0;
          else
            i = l.pendingLanes & -536870913, i = i !== 0 ? i : i & 536870912 ? 536870912 : 0;
          if (i !== 0) {
            t = i;
            l: {
              var c = l;
              a = wa;
              var f = c.current.memoizedState.isDehydrated;
              if (f && (la(c, i).flags |= 256), i = Gf(
                c,
                i,
                !1
              ), i !== 2 && i !== 6) {
                if (jf && !f) {
                  c.errorRecoveryDisabledLanes |= n, he |= n, a = 4;
                  break l;
                }
                n = it, it = a, n !== null && (it === null ? it = n : it.push.apply(
                  it,
                  n
                ));
              }
              a = i;
            }
            if (n = !1, a !== 2) continue;
          }
        }
        if (a === 1) {
          la(l, 0), Xu(l, t, 0, !0);
          break;
        }
        l: {
          switch (e = l, n = a, n) {
            case 0:
            case 1:
              throw Error(r(345));
            case 4:
              if ((t & 4194048) !== t && (t & 62914560) !== t)
                break;
            case 6:
              Xu(
                e,
                t,
                St,
                !Bu
              );
              break l;
            case 2:
              it = null;
              break;
            case 3:
            case 5:
              break;
            default:
              throw Error(r(329));
          }
          if ((t & 62914560) === t && (a = gi + 300 - st(), 10 < a)) {
            if (Xu(
              e,
              t,
              St,
              !Bu
            ), hn(e, 0, !0) !== 0) break l;
            It = t, e.timeoutHandle = ao(
              Vr.bind(
                null,
                e,
                u,
                it,
                bi,
                Yf,
                t,
                St,
                he,
                $e,
                Bu,
                n,
                "Throttled",
                -0,
                0
              ),
              a
            );
            break l;
          }
          Vr(
            e,
            u,
            it,
            bi,
            Yf,
            t,
            St,
            he,
            $e,
            Bu,
            n,
            null,
            -0,
            0
          );
        }
      }
      break;
    } while (!0);
    kt(l);
  }
  function Vr(l, t, u, e, a, n, i, c, f, y, S, E, d, h) {
    l.timeoutHandle = -1;
    var N = t.subtreeFlags, M = (n & 335544064) === n;
    if (E = null, (M || N & 8192 || (N & 16785408) === 16785408) && (E = {
      stylesheets: null,
      count: 0,
      imgCount: 0,
      imgBytes: 0,
      suspenseyImages: [],
      waitingForImages: !0,
      waitingForViewTransition: !1,
      unsuspend: Vt
    }, ht = null, jr(
      t,
      n,
      E
    ), M && (N = E, M = l.containerInfo, M = (M.nodeType === 9 ? M : M.ownerDocument).__reactViewTransition, M != null && (N.count++, N.waitingForViewTransition = !0, N = un.bind(N), M.finished.then(N, N))), N = (n & 62914560) === n ? gi - st() : (n & 4194048) === n ? xr - st() : 0, N = sh(
      E,
      N
    ), N !== null)) {
      It = n, l.cancelPendingCommit = N(
        Wr.bind(
          null,
          l,
          t,
          n,
          u,
          e,
          a,
          i,
          c,
          f,
          y,
          S,
          E,
          null,
          d,
          h
        )
      ), Xu(l, n, i, !y);
      return;
    }
    Wr(
      l,
      t,
      n,
      u,
      e,
      a,
      i,
      c,
      f,
      y,
      S,
      E
    );
  }
  function im(l) {
    for (var t = l; ; ) {
      var u = t.tag;
      if ((u === 0 || u === 11 || u === 15) && t.flags & 16384 && (u = t.updateQueue, u !== null && (u = u.stores, u !== null)))
        for (var e = 0; e < u.length; e++) {
          var a = u[e], n = a.getSnapshot;
          a = a.value;
          try {
            if (!yt(n(), a)) return !1;
          } catch {
            return !1;
          }
        }
      if (u = t.child, t.subtreeFlags & 16384 && u !== null)
        u.return = t, t = u;
      else {
        if (t === l) break;
        for (; t.sibling === null; ) {
          if (t.return === null || t.return === l) return !0;
          t = t.return;
        }
        t.sibling.return = t.return, t = t.sibling;
      }
    }
    return !0;
  }
  function Xu(l, t, u, e) {
    t = Bo(l, t), t &= ~hi, t &= ~he, l.suspendedLanes |= t, l.pingedLanes &= ~t, e && (l.warmLanes |= t), e = l.expirationTimes;
    for (var a = t; 0 < a; ) {
      var n = 31 - rt(a), i = 1 << n;
      e[n] = -1, a &= ~i;
    }
    u !== 0 && Go(l, u, t);
  }
  function Ei() {
    return (ol & 6) === 0 ? ($a(0), !1) : !0;
  }
  function xf() {
    if (I !== null) {
      if (rl === 0)
        var l = I.return;
      else
        l = I, su = ae = null, Kc(l), Xe = null, Ra = 0, l = I;
      for (; l !== null; )
        dr(l.alternate, l), l = l.return;
      I = null;
    }
  }
  function la(l, t) {
    var u = l.timeoutHandle;
    return u !== -1 && (l.timeoutHandle = -1, Mm(u)), u = l.cancelPendingCommit, u !== null && (l.cancelPendingCommit = null, u()), It = 0, xf(), gl = l, I = u = fu(l.current, null), P = t, rl = 0, gt = null, Bu = !1, Fe = ya(l, t), jf = !1, $e = St = hi = he = xu = Dl = 0, it = wa = null, Yf = !1, hu = Bo(l, t), Un(), u;
  }
  function Lr(l, t) {
    K = null, R.H = li, t === Ge || t === Xn ? (t = Ws(), rl = 3) : t === Rc ? (t = Ws(), rl = 4) : rl = t === cf ? 8 : t !== null && typeof t == "object" && typeof t.then == "function" ? 6 : 1, gt = t, I === null && (Dl = 1, ti(
      l,
      Ot(t, l.current)
    ));
  }
  function Zr() {
    var l = Zl.current;
    return l === null ? !0 : (P & 4194048) === P ? Wl === null : (P & 62914560) === P || (P & 536870912) !== 0 ? l === Wl : !1;
  }
  function Kr() {
    var l = R.H;
    return R.H = li, l === null ? li : l;
  }
  function Jr() {
    var l = R.A;
    return R.A = am, l;
  }
  function _i() {
    Dl = 4, Bu || (P & 4194048) !== P && Zl.current !== null || (Fe = !0), (xu & 134217727) === 0 && (he & 134217727) === 0 || gl === null || Xu(
      gl,
      P,
      St,
      !1
    );
  }
  function Gf(l, t, u) {
    var e = ol;
    ol |= 2;
    var a = Kr(), n = Jr();
    (gl !== l || P !== t) && (bi = null, la(l, t)), t = !1;
    var i = Dl;
    l: do
      try {
        if (rl !== 0 && I !== null) {
          var c = I, f = gt;
          switch (rl) {
            case 8:
              xf(), i = 6;
              break l;
            case 3:
            case 2:
            case 9:
            case 6:
              Zl.current === null && (t = !0);
              var y = rl;
              if (rl = 0, gt = null, ta(l, c, f, y), u && Fe) {
                i = 0;
                break l;
              }
              break;
            default:
              y = rl, rl = 0, gt = null, ta(l, c, f, y);
          }
        }
        cm(), i = Dl;
        break;
      } catch (S) {
        Lr(l, S);
      }
    while (!0);
    return t && l.shellSuspendCounter++, su = ae = null, ol = e, R.H = a, R.A = n, I === null && (gl = null, P = 0, Un()), i;
  }
  function cm() {
    for (; I !== null; ) wr(I);
  }
  function fm(l, t) {
    var u = ol;
    ol |= 2;
    var e = Kr(), a = Jr();
    gl !== l || P !== t ? (bi = null, Si = st() + 500, la(l, t)) : Fe = ya(
      l,
      t
    );
    l: do
      try {
        if (rl !== 0 && I !== null) {
          t = I;
          var n = gt;
          t: switch (rl) {
            case 1:
              rl = 0, gt = null, ta(l, t, n, 1);
              break;
            case 2:
            case 9:
              if (Fs(n)) {
                rl = 0, gt = null, Fr(t);
                break;
              }
              t = function() {
                rl !== 2 && rl !== 9 || gl !== l || (rl = 7), kt(l);
              }, n.then(t, t);
              break l;
            case 3:
              rl = 7;
              break l;
            case 4:
              rl = 5;
              break l;
            case 7:
              Fs(n) ? (rl = 0, gt = null, Fr(t)) : (rl = 0, gt = null, ta(l, t, n, 7));
              break;
            case 5:
              var i = null;
              switch (I.tag) {
                case 26:
                  i = I.memoizedState;
                case 5:
                case 27:
                  var c = I;
                  if (i ? G0(i) : c.stateNode.complete) {
                    rl = 0, gt = null;
                    var f = c.sibling;
                    if (f !== null) I = f;
                    else {
                      var y = c.return;
                      y !== null ? (I = y, Ai(y)) : I = null;
                    }
                    break t;
                  }
              }
              rl = 0, gt = null, ta(l, t, n, 5);
              break;
            case 6:
              rl = 0, gt = null, ta(l, t, n, 6);
              break;
            case 8:
              xf(), Dl = 6;
              break l;
            default:
              throw Error(r(462));
          }
        }
        om();
        break;
      } catch (S) {
        Lr(l, S);
      }
    while (!0);
    return su = ae = null, R.H = e, R.A = a, ol = u, I !== null ? 0 : (gl = null, P = 0, Un(), Dl);
  }
  function om() {
    for (; I !== null && !Nv(); )
      wr(I);
  }
  function wr(l) {
    var t = or(l.alternate, l, hu);
    l.memoizedProps = l.pendingProps, t === null ? Ai(l) : I = t;
  }
  function Fr(l) {
    var t = l, u = t.alternate;
    switch (t.tag) {
      case 15:
      case 0:
        t = ur(
          u,
          t,
          t.pendingProps,
          t.type,
          void 0,
          P
        );
        break;
      case 11:
        t = ur(
          u,
          t,
          t.pendingProps,
          t.type.render,
          t.ref,
          P
        );
        break;
      case 5:
        Kc(t);
        var e = t;
        e === xl && ($ ? (Yn(e), e.tag === 5 && e.stateNode != null && (bl = e.stateNode)) : (Yn(e), $ = !0));
      default:
        dr(u, t), t = I = Bs(t, hu), t = or(u, t, hu);
    }
    l.memoizedProps = l.pendingProps, t === null ? Ai(l) : I = t;
  }
  function ta(l, t, u, e) {
    su = ae = null, Kc(t), Xe = null, Ra = 0;
    var a = t.return;
    try {
      if (Wy(
        l,
        a,
        t,
        u,
        P
      )) {
        Dl = 1, ti(
          l,
          Ot(u, l.current)
        ), I = null;
        return;
      }
    } catch (n) {
      if (a !== null) throw I = a, n;
      Dl = 1, ti(
        l,
        Ot(u, l.current)
      ), I = null;
      return;
    }
    t.flags & 32768 ? ($ || e === 1 ? l = !0 : Fe || (P & 536870912) !== 0 ? l = !1 : (Bu = l = !0, (e === 2 || e === 9 || e === 3 || e === 6) && (e = Zl.current, e !== null && e.tag === 13 && (e.flags |= 16384))), $r(t, l)) : Ai(t);
  }
  function Ai(l) {
    var t = l;
    do {
      if ((t.flags & 32768) !== 0) {
        $r(
          t,
          Bu
        );
        return;
      }
      l = t.return;
      var u = lm(
        t.alternate,
        t,
        hu
      );
      if (u !== null) {
        I = u;
        return;
      }
      if (t = t.sibling, t !== null) {
        I = t;
        return;
      }
      I = t = l;
    } while (t !== null);
    Dl === 0 && (Dl = 5);
  }
  function $r(l, t) {
    do {
      var u = tm(l.alternate, l);
      if (u !== null) {
        u.flags &= 32767, I = u;
        return;
      }
      if (u = l.return, u !== null && (u.flags |= 32768, u.subtreeFlags = 0, u.deletions = null), !t && (l = l.sibling, l !== null)) {
        I = l;
        return;
      }
      I = l = u;
    } while (l !== null);
    Dl = 6, I = null;
  }
  function Wr(l, t, u, e, a, n, i, c, f, y, S, E) {
    l.cancelPendingCommit = null;
    do
      zi();
    while (Ol !== 0);
    if ((ol & 6) !== 0) throw Error(r(327));
    if (t !== null) {
      if (t === l.current) throw Error(r(177));
      l === gl && (I = gl = null, P = 0), ge = t, Bt = l, It = u, Bf = a, Gr = e, sm(
        l,
        t,
        u,
        i,
        c,
        f,
        E
      );
    }
  }
  function sm(l, t, u, e, a, n, i) {
    var c = t.lanes | t.childLanes;
    if (qf = c, c |= bc, qv(
      l,
      u,
      c,
      e,
      a,
      n
    ), Ie = null, (u & 335544064) === u ? (ke = xy(l), e = 10262) : (ke = null, e = 10256), (t.subtreeFlags & e) !== 0 || (t.flags & e) !== 0 ? (l.callbackNode = null, l.callbackPriority = 0, hm(rn, function() {
      return Lf(), null;
    })) : (l.callbackNode = null, l.callbackPriority = 0), oi = !1, e = (t.flags & 13878) !== 0, (t.subtreeFlags & 13878) !== 0 || e) {
      e = R.T, R.T = null, a = L.p, L.p = 2, n = ol, ol |= 4;
      try {
        um(l, t, u);
      } finally {
        ol = n, L.p = a, R.T = e;
      }
    }
    Ol = 1, oi ? We = qm(
      i,
      l.containerInfo,
      ke,
      Xf,
      Qf,
      rm,
      Vf,
      Lf,
      dm
    ) : (Xf(), Qf(), Vf());
  }
  function dm(l) {
    if (Ol !== 0) {
      var t = Bt.onRecoverableError;
      t(l, { componentStack: null });
    }
  }
  function rm() {
    Ol === 3 && (Ol = 0, Rr(ge, Bt), Ol = 4);
  }
  function Xf() {
    if (Ol === 1) {
      Ol = 0;
      var l = Bt, t = ge, u = It, e = (t.flags & 13878) !== 0;
      if ((t.subtreeFlags & 13878) !== 0 || e) {
        e = R.T, R.T = null;
        var a = L.p;
        L.p = 2;
        var n = ol;
        ol |= 4;
        try {
          Za = ri = !1, Mr(t, l, u), u = to;
          var i = Ds(l.containerInfo), c = u.focusedElem, f = u.selectionRange;
          if (i !== c && c && c.ownerDocument && Ns(
            c.ownerDocument.documentElement,
            c
          )) {
            if (f !== null && yc(c)) {
              var y = f.start, S = f.end;
              if (S === void 0 && (S = y), "selectionStart" in c)
                c.selectionStart = y, c.selectionEnd = Math.min(
                  S,
                  c.value.length
                );
              else {
                var E = c.ownerDocument || document, d = E && E.defaultView || window;
                if (d.getSelection) {
                  var h = d.getSelection(), N = c.textContent.length, M = Math.min(f.start, N), J = f.end === void 0 ? M : Math.min(f.end, N);
                  !h.extend && M > J && (i = J, J = M, M = i);
                  var v = Os(
                    c,
                    M
                  ), o = Os(
                    c,
                    J
                  );
                  if (v && o && (h.rangeCount !== 1 || h.anchorNode !== v.node || h.anchorOffset !== v.offset || h.focusNode !== o.node || h.focusOffset !== o.offset)) {
                    var m = E.createRange();
                    m.setStart(v.node, v.offset), h.removeAllRanges(), M > J ? (h.addRange(m), h.extend(o.node, o.offset)) : (m.setEnd(o.node, o.offset), h.addRange(m));
                  }
                }
              }
            }
            for (E = [], h = c; h = h.parentNode; )
              h.nodeType === 1 && E.push({
                element: h,
                left: h.scrollLeft,
                top: h.scrollTop
              });
            for (typeof c.focus == "function" && c.focus(), c = 0; c < E.length; c++) {
              var T = E[c];
              T.element.scrollLeft = T.left, T.element.scrollTop = T.top;
            }
          }
          oa = !!lo, to = lo = null;
        } finally {
          ol = n, L.p = a, R.T = e;
        }
      }
      l.current = t, Ol = 2;
    }
  }
  function Qf() {
    if (Ol === 2) {
      Ol = 0;
      var l = Bt, t = ge, u = (t.flags & 8772) !== 0;
      if ((t.subtreeFlags & 8772) !== 0 || u) {
        u = R.T, R.T = null;
        var e = L.p;
        L.p = 2;
        var a = ol;
        ol |= 4;
        try {
          zr(l, t.alternate, t);
        } finally {
          ol = a, L.p = e, R.T = u;
        }
      }
      Ol = 3;
    }
  }
  function Vf() {
    if (Ol === 4 || Ol === 3) {
      Ol = 0;
      var l = We;
      We = null, Dv();
      var t = Bt, u = ge, e = It, a = Gr, n = (e & 335544064) === e ? 10262 : 10256;
      if ((u.subtreeFlags & n) !== 0 || (u.flags & n) !== 0 ? Ol = 5 : (Ol = 0, ge = Bt = null, Ir(t, t.pendingLanes)), n = t.pendingLanes, n === 0 && (Gu = null), Wi(e), u = u.stateNode, dt && typeof dt.onCommitFiberRoot == "function")
        try {
          dt.onCommitFiberRoot(
            va,
            u,
            void 0,
            (u.current.flags & 128) === 128
          );
        } catch {
        }
      if (a !== null) {
        u = R.T, n = L.p, L.p = 2, R.T = null;
        try {
          for (var i = t.onRecoverableError, c = 0; c < a.length; c++) {
            var f = a[c];
            i(f.value, {
              componentStack: f.stack
            });
          }
        } finally {
          R.T = u, L.p = n;
        }
      }
      if (a = Ie, i = ke, ke = null, a !== null && (Ie = null, i === null && (i = []), l !== null))
        for (f = 0; f < a.length; f++)
          u = (0, a[f])(
            i
          ), u !== void 0 && l.finished.finally(u);
      (It & 3) !== 0 && zi(), kt(t), n = t.pendingLanes, (e & 261930) !== 0 && (n & 42) !== 0 ? t === Ti ? Fa++ : (Fa = 0, Ti = t) : (Fa = 0, Ti = null), $a(0);
    }
  }
  function Ir(l, t) {
    (l.pooledCacheLanes &= t) === 0 && (t = l.pooledCache, t != null && (l.pooledCache = null, Ua(t)));
  }
  function zi() {
    return We !== null && (We.skipTransition(), We = null), Xf(), Qf(), Vf(), Lf();
  }
  function Lf() {
    if (Ol !== 5) return !1;
    var l = Bt, t = qf;
    qf = 0;
    var u = Wi(It), e = R.T, a = L.p;
    try {
      L.p = 32 > u ? 32 : u, R.T = null, u = Bf, Bf = null;
      var n = Bt, i = It;
      if (Ol = 0, ge = Bt = null, It = 0, (ol & 6) !== 0) throw Error(r(331));
      var c = ol;
      if (ol |= 4, qr(n.current), Hr(
        n,
        n.current,
        i,
        u
      ), ol = c, $a(0, !1), dt && typeof dt.onPostCommitFiberRoot == "function")
        try {
          dt.onPostCommitFiberRoot(va, n);
        } catch {
        }
      return !0;
    } finally {
      L.p = a, R.T = e, Ir(l, t);
    }
  }
  function kr(l, t, u) {
    t = Ot(u, t), t = nf(l.stateNode, t, 2), l = pu(l, t, 2), l !== null && (ma(l, 2), kt(l));
  }
  function vl(l, t, u) {
    if (l.tag === 3)
      kr(l, l, u);
    else
      for (; t !== null; ) {
        if (t.tag === 3) {
          kr(
            t,
            l,
            u
          );
          break;
        } else if (t.tag === 1) {
          var e = t.stateNode;
          if (typeof t.type.getDerivedStateFromError == "function" || typeof e.componentDidCatch == "function" && (Gu === null || !Gu.has(e))) {
            l = Ot(u, l), u = Fd(2), e = pu(t, u, 2), e !== null && ($d(
              u,
              e,
              t,
              l
            ), ma(e, 2), kt(e));
            break;
          }
        }
        t = t.return;
      }
  }
  function Zf(l, t, u) {
    var e = l.pingCache;
    if (e === null) {
      e = l.pingCache = new nm();
      var a = /* @__PURE__ */ new Set();
      e.set(t, a);
    } else
      a = e.get(t), a === void 0 && (a = /* @__PURE__ */ new Set(), e.set(t, a));
    a.has(u) || (jf = !0, a.add(u), l = vm.bind(null, l, t, u), t.then(l, l));
  }
  function vm(l, t, u) {
    var e = l.pingCache;
    e !== null && e.delete(t), l.pingedLanes |= l.suspendedLanes & u, l.warmLanes &= ~u, gl === l && (P & u) === u && ((Dl === 4 || Dl === 3 && (P & 62914560) === P && 300 > st() - gi) && (ol & 2) === 0 ? la(l, 0) : hi |= u, $e === P && ($e = 0)), kt(l);
  }
  function Pr(l, t) {
    t === 0 && (t = xo()), l = te(l, t), l !== null && (ma(l, t), kt(l));
  }
  function ym(l) {
    var t = l.memoizedState, u = 0;
    t !== null && (u = t.retryLane), Pr(l, u);
  }
  function mm(l, t) {
    var u = 0;
    switch (l.tag) {
      case 31:
      case 13:
        var e = l.stateNode, a = l.memoizedState;
        a !== null && (u = a.retryLane);
        break;
      case 19:
        e = l.stateNode;
        break;
      case 22:
        e = l.stateNode._retryCache;
        break;
      default:
        throw Error(r(314));
    }
    e !== null && e.delete(t), Pr(l, u);
  }
  function hm(l, t) {
    return Ji(l, t);
  }
  var ua = null, ea = null, Kf = !1, Oi = !1, Jf = !1, Qu = 0;
  function kt(l) {
    l !== ea && l.next === null && (ea === null ? ua = ea = l : ea = ea.next = l), Oi = !0, Kf || (Kf = !0, Sm());
  }
  function $a(l, t) {
    if (!Jf && Oi) {
      Jf = !0;
      do
        for (var u = !1, e = ua; e !== null; ) {
          if (l !== 0) {
            var a = e.pendingLanes;
            if (a === 0) var n = 0;
            else {
              var i = e.suspendedLanes, c = e.pingedLanes;
              n = (1 << 31 - rt(42 | l) + 1) - 1, n &= a & ~(i & ~c), n = n & 201326741 ? n & 201326741 | 1 : n ? n | 2 : 0;
            }
            n !== 0 && (u = !0, e0(e, n));
          } else
            n = P, n = hn(
              e,
              e === gl ? n : 0,
              e.cancelPendingCommit !== null || e.timeoutHandle !== -1
            ), (n & 3) === 0 || ya(e, n) || (u = !0, e0(e, n));
          e = e.next;
        }
      while (u);
      Jf = !1;
    }
  }
  function gm() {
    l0();
  }
  function l0() {
    Oi = Kf = !1;
    var l = 0;
    Qu !== 0 && Um() && (l = Qu);
    for (var t = st(), u = null, e = ua; e !== null; ) {
      var a = e.next, n = t0(e, t);
      n === 0 ? (e.next = null, u === null ? ua = a : u.next = a, a === null && (ea = u)) : (u = e, (l !== 0 || (n & 3) !== 0) && (Oi = !0)), e = a;
    }
    Ol !== 0 && Ol !== 5 || $a(l), Qu !== 0 && (Qu = 0);
  }
  function t0(l, t) {
    for (var u = l.suspendedLanes, e = l.pingedLanes, a = l.expirationTimes, n = l.pendingLanes & -62914561; 0 < n; ) {
      var i = 31 - rt(n), c = 1 << i, f = a[i];
      f === -1 ? ((c & u) === 0 || (c & e) !== 0) && (a[i] = Yv(c, t)) : f <= t && (l.expiredLanes |= c), n &= ~c;
    }
    if (t = gl, u = P, u = hn(
      l,
      l === t ? u : 0,
      l.cancelPendingCommit !== null || l.timeoutHandle !== -1
    ), e = l.callbackNode, u === 0 || l === t && (rl === 2 || rl === 9) || l.cancelPendingCommit !== null)
      return e !== null && e !== null && wi(e), l.callbackNode = null, l.callbackPriority = 0;
    if ((u & 3) === 0 || ya(l, u)) {
      if (t = u & -u, t === l.callbackPriority) return t;
      switch (e !== null && wi(e), Wi(u)) {
        case 2:
        case 8:
          u = Yo;
          break;
        case 32:
          u = rn;
          break;
        case 268435456:
          u = qo;
          break;
        default:
          u = rn;
      }
      return e = u0.bind(null, l), u = Ji(u, e), l.callbackPriority = t, l.callbackNode = u, t;
    }
    return e !== null && e !== null && wi(e), l.callbackPriority = 2, l.callbackNode = null, 2;
  }
  function u0(l, t) {
    if (Ol !== 0 && Ol !== 5)
      return l.callbackNode = null, l.callbackPriority = 0, null;
    var u = l.callbackNode;
    if (zi() && l.callbackNode !== u)
      return null;
    var e = P;
    return e = hn(
      l,
      l === gl ? e : 0,
      l.cancelPendingCommit !== null || l.timeoutHandle !== -1
    ), e === 0 ? null : (Qr(l, e, t), t0(l, st()), l.callbackNode != null && l.callbackNode === u ? u0.bind(null, l) : null);
  }
  function e0(l, t) {
    if (zi()) return null;
    Qr(l, t, !0);
  }
  function Sm() {
    pm(function() {
      (ol & 6) !== 0 ? Ji(
        jo,
        gm
      ) : l0();
    });
  }
  function wf() {
    if (Qu === 0) {
      var l = ce;
      l === 0 && (l = vn, vn <<= 1, (vn & 261888) === 0 && (vn = 256)), Qu = l;
    }
    return Qu;
  }
  function a0(l) {
    return l == null || typeof l == "symbol" || typeof l == "boolean" ? null : typeof l == "function" ? l : En(l);
  }
  function bm(l, t, u, e, a) {
    if (t === "submit" && u && u.stateNode === a) {
      var n = a0(
        (a[ut] || null).action
      ), i = e.submitter;
      i && (t = (t = i[ut] || null) ? a0(t.formAction) : i.getAttribute("formAction"), t !== null && (n = t, i = null));
      var c = new On(
        "action",
        "action",
        null,
        e,
        a
      );
      l.push({
        event: c,
        listeners: [
          {
            instance: null,
            listener: function() {
              if (e.defaultPrevented) {
                if (Qu !== 0) {
                  var f = new FormData(a, i);
                  lf(
                    u,
                    {
                      pending: !0,
                      data: f,
                      method: a.method,
                      action: n
                    },
                    null,
                    f
                  );
                }
              } else
                typeof n == "function" && (c.preventDefault(), f = new FormData(a, i), lf(
                  u,
                  {
                    pending: !0,
                    data: f,
                    method: a.method,
                    action: n
                  },
                  n,
                  f
                ));
            },
            currentTarget: a
          }
        ]
      });
    }
  }
  for (var Ff = 0; Ff < Sc.length; Ff++) {
    var $f = Sc[Ff], Tm = $f.toLowerCase(), Em = $f[0].toUpperCase() + $f.slice(1);
    Ht(
      Tm,
      "on" + Em
    );
  }
  Ht(Ms, "onAnimationEnd"), Ht(ps, "onAnimationIteration"), Ht(Rs, "onAnimationStart"), Ht("dblclick", "onDoubleClick"), Ht("focusin", "onFocus"), Ht("focusout", "onBlur"), Ht(My, "onTransitionRun"), Ht(py, "onTransitionStart"), Ht(Ry, "onTransitionCancel"), Ht(Hs, "onTransitionEnd"), Oe("onMouseEnter", ["mouseout", "mouseover"]), Oe("onMouseLeave", ["mouseout", "mouseover"]), Oe("onPointerEnter", ["pointerout", "pointerover"]), Oe("onPointerLeave", ["pointerout", "pointerover"]), ku(
    "onChange",
    "change click focusin focusout input keydown keyup selectionchange".split(" ")
  ), ku(
    "onSelect",
    "focusout contextmenu dragend focusin keydown keyup mousedown mouseup selectionchange".split(
      " "
    )
  ), ku("onBeforeInput", [
    "compositionend",
    "keypress",
    "textInput",
    "paste"
  ]), ku(
    "onCompositionEnd",
    "compositionend focusout keydown keypress keyup mousedown".split(" ")
  ), ku(
    "onCompositionStart",
    "compositionstart focusout keydown keypress keyup mousedown".split(" ")
  ), ku(
    "onCompositionUpdate",
    "compositionupdate focusout keydown keypress keyup mousedown".split(" ")
  );
  var Wa = "abort canplay canplaythrough durationchange emptied encrypted ended error loadeddata loadedmetadata loadstart pause play playing progress ratechange resize seeked seeking stalled suspend timeupdate volumechange waiting".split(
    " "
  ), _m = new Set(
    "beforetoggle cancel close invalid load scroll scrollend toggle".split(" ").concat(Wa)
  );
  function n0(l, t) {
    t = (t & 4) !== 0;
    for (var u = 0; u < l.length; u++) {
      var e = l[u], a = e.event;
      e = e.listeners;
      l: {
        var n = void 0;
        if (t)
          for (var i = e.length - 1; 0 <= i; i--) {
            var c = e[i], f = c.instance, y = c.currentTarget;
            if (c = c.listener, f !== n && a.isPropagationStopped())
              break l;
            n = c, a.currentTarget = y;
            try {
              n(a);
            } catch (S) {
              Cn(S);
            }
            a.currentTarget = null, n = f;
          }
        else
          for (i = 0; i < e.length; i++) {
            if (c = e[i], f = c.instance, y = c.currentTarget, c = c.listener, f !== n && a.isPropagationStopped())
              break l;
            n = c, a.currentTarget = y;
            try {
              n(a);
            } catch (S) {
              Cn(S);
            }
            a.currentTarget = null, n = f;
          }
      }
    }
  }
  function k(l, t) {
    var u = t[Zo];
    u === void 0 && (u = t[Zo] = /* @__PURE__ */ new Set());
    var e = l + "__bubble";
    u.has(e) || (i0(t, l, 2, !1), u.add(e));
  }
  function Wf(l, t, u) {
    var e = 0;
    t && (e |= 4), i0(
      u,
      l,
      e,
      t
    );
  }
  var Ni = "_reactListening" + Math.random().toString(36).slice(2);
  function If(l) {
    if (!l[Ni]) {
      l[Ni] = !0, wo.forEach(function(u) {
        u !== "selectionchange" && (_m.has(u) || Wf(u, !1, l), Wf(u, !0, l));
      });
      var t = l.nodeType === 9 ? l : l.ownerDocument;
      t === null || t[Ni] || (t[Ni] = !0, Wf("selectionchange", !1, t));
    }
  }
  function i0(l, t, u, e) {
    switch ($0(t)) {
      case 2:
        var a = yh;
        break;
      case 8:
        a = mh;
        break;
      default:
        a = So;
    }
    u = a.bind(
      null,
      t,
      u,
      l
    ), a = void 0, !ac || t !== "touchstart" && t !== "touchmove" && t !== "wheel" || (a = !0), e ? a !== void 0 ? l.addEventListener(t, u, {
      capture: !0,
      passive: a
    }) : l.addEventListener(t, u, !0) : a !== void 0 ? l.addEventListener(t, u, {
      passive: a
    }) : l.addEventListener(t, u, !1);
  }
  function kf(l, t, u, e, a) {
    var n = e;
    if ((t & 1) === 0 && (t & 2) === 0 && e !== null)
      l: for (; ; ) {
        if (e === null) return;
        var i = e.tag;
        if (i === 3 || i === 4) {
          var c = e.stateNode.containerInfo;
          if (c === a) break;
          if (i === 4)
            for (i = e.return; i !== null; ) {
              var f = i.tag;
              if ((f === 3 || f === 4) && i.stateNode.containerInfo === a)
                return;
              i = i.return;
            }
          for (; c !== null; ) {
            if (i = Iu(c), i === null) return;
            if (f = i.tag, f === 5 || f === 6 || f === 26 || f === 27) {
              e = n = i;
              continue l;
            }
            c = c.parentNode;
          }
        }
        e = e.return;
      }
    is(function() {
      var y = n, S = uc(u), E = [];
      l: {
        var d = js.get(l);
        if (d !== void 0) {
          var h = On, N = l;
          switch (l) {
            case "keypress":
              if (An(u) === 0) break l;
            case "keydown":
            case "keyup":
              h = iy;
              break;
            case "focusin":
              N = "focus", h = fc;
              break;
            case "focusout":
              N = "blur", h = fc;
              break;
            case "beforeblur":
            case "afterblur":
              h = fc;
              break;
            case "click":
              if (u.button === 2) break l;
            case "auxclick":
            case "dblclick":
            case "mousedown":
            case "mousemove":
            case "mouseup":
            case "mouseout":
            case "mouseover":
            case "contextmenu":
              h = os;
              break;
            case "drag":
            case "dragend":
            case "dragenter":
            case "dragexit":
            case "dragleave":
            case "dragover":
            case "dragstart":
            case "drop":
              h = Fv;
              break;
            case "touchcancel":
            case "touchend":
            case "touchmove":
            case "touchstart":
              h = dy;
              break;
            case Ms:
            case ps:
            case Rs:
              h = Iv;
              break;
            case Hs:
              h = vy;
              break;
            case "scroll":
            case "scrollend":
              h = Jv;
              break;
            case "wheel":
              h = my;
              break;
            case "copy":
            case "cut":
            case "paste":
              h = Pv;
              break;
            case "gotpointercapture":
            case "lostpointercapture":
            case "pointercancel":
            case "pointerdown":
            case "pointermove":
            case "pointerout":
            case "pointerover":
            case "pointerup":
              h = ds;
              break;
            case "submit":
              h = oy;
              break;
            case "toggle":
            case "beforetoggle":
              h = gy;
          }
          var M = (t & 4) !== 0, J = !M && (l === "scroll" || l === "scrollend"), v = M ? d !== null ? d + "Capture" : null : d;
          M = [];
          for (var o = y, m; o !== null; ) {
            var T = o;
            if (m = T.stateNode, T = T.tag, T !== 5 && T !== 26 && T !== 27 || m === null || v === null || (T = Sa(o, v), T != null && M.push(
              Ia(o, T, m)
            )), J) break;
            o = o.return;
          }
          0 < M.length && (d = new h(
            d,
            N,
            null,
            u,
            S
          ), E.push({ event: d, listeners: M }));
        }
      }
      if ((t & 7) === 0) {
        l: {
          if (h = l === "mouseover" || l === "pointerover", d = l === "mouseout" || l === "pointerout", h && u !== tc && (N = u.relatedTarget || u.fromElement) && (Iu(N) || N[_e]))
            break l;
          (d || h) && (N = S.window === S ? S : (h = S.ownerDocument) ? h.defaultView || h.parentWindow : window, d ? (h = u.relatedTarget || u.toElement, d = y, h = h ? Iu(h) : null, h !== null && (J = w(h), M = h.tag, h !== J || M !== 5 && M !== 27 && M !== 6) && (h = null)) : (d = null, h = y), d !== h && (M = os, T = "onMouseLeave", v = "onMouseEnter", o = "mouse", (l === "pointerout" || l === "pointerover") && (M = ds, T = "onPointerLeave", v = "onPointerEnter", o = "pointer"), J = d == null ? N : ga(d), m = h == null ? N : ga(h), N = new M(
            T,
            o + "leave",
            d,
            u,
            S
          ), N.target = J, N.relatedTarget = m, T = null, Iu(S) === y && (M = new M(
            v,
            o + "enter",
            h,
            u,
            S
          ), M.target = m, M.relatedTarget = J, T = M), J = T, M = d && h ? $l(
            d,
            h,
            Am
          ) : null, d !== null && c0(
            E,
            N,
            d,
            M,
            !1
          ), h !== null && J !== null && c0(
            E,
            J,
            h,
            M,
            !0
          )));
        }
        l: {
          if (d = y ? ga(y) : window, h = d.nodeName && d.nodeName.toLowerCase(), h === "select" || h === "input" && d.type === "file")
            var U = bs;
          else if (gs(d))
            if (Ts)
              U = Dy;
            else {
              U = Oy;
              var ll = zy;
            }
          else
            h = d.nodeName, !h || h.toLowerCase() !== "input" || d.type !== "checkbox" && d.type !== "radio" ? y && lc(y.elementType) && (U = bs) : U = Ny;
          if (U && (U = U(l, y))) {
            Ss(
              E,
              U,
              u,
              S
            );
            break l;
          }
          ll && ll(l, d, y);
        }
        switch (ll = y ? ga(y) : window, l) {
          case "focusin":
            (gs(ll) || ll.contentEditable === "true") && (pe = ll, mc = y, Na = null);
            break;
          case "focusout":
            Na = mc = pe = null;
            break;
          case "mousedown":
            hc = !0;
            break;
          case "contextmenu":
          case "mouseup":
          case "dragend":
            hc = !1, Cs(E, u, S);
            break;
          case "selectionchange":
            if (Uy) break;
          case "keydown":
          case "keyup":
            Cs(E, u, S);
        }
        var H;
        if (sc)
          l: {
            switch (l) {
              case "compositionstart":
                var G = "onCompositionStart";
                break l;
              case "compositionend":
                G = "onCompositionEnd";
                break l;
              case "compositionupdate":
                G = "onCompositionUpdate";
                break l;
            }
            G = void 0;
          }
        else
          Me ? ms(l, u) && (G = "onCompositionEnd") : l === "keydown" && u.keyCode === 229 && (G = "onCompositionStart");
        G && (rs && u.locale !== "ko" && (Me || G !== "onCompositionStart" ? G === "onCompositionEnd" && Me && (H = cs()) : (_u = S, nc = "value" in _u ? _u.value : _u.textContent, Me = !0)), ll = Di(y, G), 0 < ll.length && (G = new ss(
          G,
          l,
          null,
          u,
          S
        ), E.push({ event: G, listeners: ll }), H ? G.data = H : (H = hs(u), H !== null && (G.data = H)))), (H = by ? Ty(l, u) : Ey(l, u)) && (G = Di(y, "onBeforeInput"), 0 < G.length && (ll = new ss(
          "onBeforeInput",
          "beforeinput",
          null,
          u,
          S
        ), E.push({
          event: ll,
          listeners: G
        }), ll.data = H)), bm(
          E,
          l,
          y,
          u,
          S
        );
      }
      n0(E, t);
    });
  }
  function Ia(l, t, u) {
    return {
      instance: l,
      listener: t,
      currentTarget: u
    };
  }
  function Di(l, t) {
    for (var u = t + "Capture", e = []; l !== null; ) {
      var a = l, n = a.stateNode;
      if (a = a.tag, a !== 5 && a !== 26 && a !== 27 || n === null || (a = Sa(l, u), a != null && e.unshift(
        Ia(l, a, n)
      ), a = Sa(l, t), a != null && e.push(
        Ia(l, a, n)
      )), l.tag === 3) return e;
      l = l.return;
    }
    return [];
  }
  function Am(l) {
    if (l === null) return null;
    do
      l = l.return;
    while (l && l.tag !== 5 && l.tag !== 27);
    return l || null;
  }
  function c0(l, t, u, e, a) {
    for (var n = t._reactName, i = []; u !== null && u !== e; ) {
      var c = u, f = c.alternate, y = c.stateNode;
      if (c = c.tag, f !== null && f === e) break;
      c !== 5 && c !== 26 && c !== 27 || y === null || (f = y, a ? (y = Sa(u, n), y != null && i.unshift(
        Ia(u, y, f)
      )) : a || (y = Sa(u, n), y != null && i.push(
        Ia(u, y, f)
      ))), u = u.return;
    }
    i.length !== 0 && l.push({ event: t, listeners: i });
  }
  var zm = /\r\n?/g, Om = /\u0000|\uFFFD/g;
  function f0(l) {
    return (typeof l == "string" ? l : "" + l).replace(zm, `
`).replace(Om, "");
  }
  function o0(l, t) {
    return t = f0(t), f0(l) === t;
  }
  function yl(l, t, u, e, a, n) {
    switch (u) {
      case "children":
        if (typeof e == "string")
          t === "body" || t === "textarea" && e === "" || De(l, e);
        else if (typeof e == "number" || typeof e == "bigint")
          t !== "body" && De(l, "" + e);
        else return;
        break;
      case "className":
        Tn(l, "class", e);
        break;
      case "tabIndex":
        Tn(l, "tabindex", e);
        break;
      case "dir":
      case "role":
      case "viewBox":
      case "width":
      case "height":
        Tn(l, u, e);
        break;
      case "style":
        as(l, e, n);
        return;
      case "data":
        if (t !== "object") {
          Tn(l, "data", e);
          break;
        }
      case "src":
      case "href":
        if (e === "" && (t !== "a" || u !== "href")) {
          l.removeAttribute(u);
          break;
        }
        if (e == null || typeof e == "function" || typeof e == "symbol" || typeof e == "boolean") {
          l.removeAttribute(u);
          break;
        }
        e = En(e), l.setAttribute(u, e);
        break;
      case "action":
      case "formAction":
        if (typeof e == "function") {
          l.setAttribute(
            u,
            "javascript:throw new Error('A React form was unexpectedly submitted. If you called form.submit() manually, consider using form.requestSubmit() instead. If you\\'re trying to use event.stopPropagation() in a submit event handler, consider also calling event.preventDefault().')"
          );
          break;
        } else
          typeof n == "function" && (u === "formAction" ? (t !== "input" && yl(l, t, "name", a.name, a, null), yl(
            l,
            t,
            "formEncType",
            a.formEncType,
            a,
            null
          ), yl(
            l,
            t,
            "formMethod",
            a.formMethod,
            a,
            null
          ), yl(
            l,
            t,
            "formTarget",
            a.formTarget,
            a,
            null
          )) : (yl(l, t, "encType", a.encType, a, null), yl(l, t, "method", a.method, a, null), yl(l, t, "target", a.target, a, null)));
        if (e == null || typeof e == "symbol" || typeof e == "boolean") {
          l.removeAttribute(u);
          break;
        }
        e = En(e), l.setAttribute(u, e);
        break;
      case "onClick":
        e != null && (l.onclick = Vt);
        return;
      case "onScroll":
        e != null && k("scroll", l);
        return;
      case "onScrollEnd":
        e != null && k("scrollend", l);
        return;
      case "dangerouslySetInnerHTML":
        if (e != null) {
          if (typeof e != "object" || !("__html" in e))
            throw Error(r(61));
          if (u = e.__html, u != null) {
            if (a.children != null) throw Error(r(60));
            (n != null ? n.__html : void 0) !== u && (l.innerHTML = u);
          }
        }
        break;
      case "multiple":
        l.multiple = e && typeof e != "function" && typeof e != "symbol";
        break;
      case "muted":
        l.muted = e && typeof e != "function" && typeof e != "symbol";
        break;
      case "suppressContentEditableWarning":
      case "suppressHydrationWarning":
      case "defaultValue":
      case "defaultChecked":
      case "innerHTML":
      case "ref":
        break;
      case "autoFocus":
        break;
      case "xlinkHref":
        if (e == null || typeof e == "function" || typeof e == "boolean" || typeof e == "symbol") {
          l.removeAttribute("xlink:href");
          break;
        }
        u = En(e), l.setAttributeNS(
          "http://www.w3.org/1999/xlink",
          "xlink:href",
          u
        );
        break;
      case "contentEditable":
      case "spellCheck":
      case "draggable":
      case "value":
      case "autoReverse":
      case "externalResourcesRequired":
      case "focusable":
      case "preserveAlpha":
        e != null && typeof e != "function" && typeof e != "symbol" ? l.setAttribute(u, e) : l.removeAttribute(u);
        break;
      case "inert":
      case "allowFullScreen":
      case "async":
      case "autoPlay":
      case "controls":
      case "credentialless":
      case "default":
      case "defer":
      case "disabled":
      case "disablePictureInPicture":
      case "disableRemotePlayback":
      case "formNoValidate":
      case "hidden":
      case "loop":
      case "noModule":
      case "noValidate":
      case "open":
      case "playsInline":
      case "readOnly":
      case "required":
      case "reversed":
      case "scoped":
      case "seamless":
      case "itemScope":
        e && typeof e != "function" && typeof e != "symbol" ? l.setAttribute(u, "") : l.removeAttribute(u);
        break;
      case "capture":
      case "download":
        e === !0 ? l.setAttribute(u, "") : e !== !1 && e != null && typeof e != "function" && typeof e != "symbol" ? l.setAttribute(u, e) : l.removeAttribute(u);
        break;
      case "cols":
      case "rows":
      case "size":
      case "span":
        e != null && typeof e != "function" && typeof e != "symbol" && !isNaN(e) && 1 <= e ? l.setAttribute(u, e) : l.removeAttribute(u);
        break;
      case "rowSpan":
      case "start":
        e == null || typeof e == "function" || typeof e == "symbol" || isNaN(e) ? l.removeAttribute(u) : l.setAttribute(u, e);
        break;
      case "popover":
        k("beforetoggle", l), k("toggle", l), bn(l, "popover", e);
        break;
      case "xlinkActuate":
        au(
          l,
          "http://www.w3.org/1999/xlink",
          "xlink:actuate",
          e
        );
        break;
      case "xlinkArcrole":
        au(
          l,
          "http://www.w3.org/1999/xlink",
          "xlink:arcrole",
          e
        );
        break;
      case "xlinkRole":
        au(
          l,
          "http://www.w3.org/1999/xlink",
          "xlink:role",
          e
        );
        break;
      case "xlinkShow":
        au(
          l,
          "http://www.w3.org/1999/xlink",
          "xlink:show",
          e
        );
        break;
      case "xlinkTitle":
        au(
          l,
          "http://www.w3.org/1999/xlink",
          "xlink:title",
          e
        );
        break;
      case "xlinkType":
        au(
          l,
          "http://www.w3.org/1999/xlink",
          "xlink:type",
          e
        );
        break;
      case "xmlBase":
        au(
          l,
          "http://www.w3.org/XML/1998/namespace",
          "xml:base",
          e
        );
        break;
      case "xmlLang":
        au(
          l,
          "http://www.w3.org/XML/1998/namespace",
          "xml:lang",
          e
        );
        break;
      case "xmlSpace":
        au(
          l,
          "http://www.w3.org/XML/1998/namespace",
          "xml:space",
          e
        );
        break;
      case "is":
        bn(l, "is", e);
        break;
      case "innerText":
      case "textContent":
        return;
      default:
        if (!(2 < u.length) || u[0] !== "o" && u[0] !== "O" || u[1] !== "n" && u[1] !== "N")
          u = Zv.get(u) || u, bn(l, u, e);
        else return;
    }
    nl = !0;
  }
  function Pf(l, t, u, e, a, n) {
    switch (u) {
      case "style":
        as(l, e, n);
        return;
      case "dangerouslySetInnerHTML":
        if (e != null) {
          if (typeof e != "object" || !("__html" in e))
            throw Error(r(61));
          if (u = e.__html, u != null) {
            if (a.children != null) throw Error(r(60));
            (n != null ? n.__html : void 0) !== u && (l.innerHTML = u);
          }
        }
        break;
      case "children":
        if (typeof e == "string") De(l, e);
        else if (typeof e == "number" || typeof e == "bigint")
          De(l, "" + e);
        else return;
        break;
      case "onScroll":
        e != null && k("scroll", l);
        return;
      case "onScrollEnd":
        e != null && k("scrollend", l);
        return;
      case "onClick":
        e != null && (l.onclick = Vt);
        return;
      case "suppressContentEditableWarning":
      case "suppressHydrationWarning":
      case "innerHTML":
      case "ref":
        return;
      case "innerText":
      case "textContent":
        return;
      default:
        if (!Fo.hasOwnProperty(u))
          l: {
            if (u[0] === "o" && u[1] === "n" && (a = u.endsWith("Capture"), n = u.slice(2, a ? u.length - 7 : void 0), t = l[ut] || null, t = t != null ? t[u] : null, typeof t == "function" && l.removeEventListener(n, t, a), typeof e == "function")) {
              typeof t != "function" && t !== null && (u in l ? l[u] = null : l.hasAttribute(u) && l.removeAttribute(u)), l.addEventListener(n, e, a);
              break l;
            }
            nl = !0, u in l ? l[u] = e : e === !0 ? l.setAttribute(u, "") : bn(l, u, e);
          }
        return;
    }
    nl = !0;
  }
  function wl(l, t, u) {
    switch (t) {
      case "div":
      case "span":
      case "svg":
      case "path":
      case "a":
      case "g":
      case "p":
      case "li":
        break;
      case "img":
        k("error", l), k("load", l);
        var e = !1, a = !1, n;
        for (n in u)
          if (u.hasOwnProperty(n)) {
            var i = u[n];
            if (i != null)
              switch (n) {
                case "src":
                  e = !0;
                  break;
                case "srcSet":
                  a = !0;
                  break;
                case "children":
                case "dangerouslySetInnerHTML":
                  throw Error(r(137, t));
                default:
                  yl(l, t, n, i, u, null);
              }
          }
        a && yl(l, t, "srcSet", u.srcSet, u, null), e && yl(l, t, "src", u.src, u, null);
        return;
      case "input":
        k("invalid", l);
        var c = n = i = a = null, f = null, y = null;
        for (e in u)
          if (u.hasOwnProperty(e)) {
            var S = u[e];
            if (S != null)
              switch (e) {
                case "name":
                  a = S;
                  break;
                case "type":
                  i = S;
                  break;
                case "checked":
                  f = S;
                  break;
                case "defaultChecked":
                  y = S;
                  break;
                case "value":
                  n = S;
                  break;
                case "defaultValue":
                  c = S;
                  break;
                case "children":
                case "dangerouslySetInnerHTML":
                  if (S != null)
                    throw Error(r(137, t));
                  break;
                default:
                  yl(l, t, e, S, u, null);
              }
          }
        ls(
          l,
          n,
          c,
          f,
          y,
          i,
          a,
          !1
        );
        return;
      case "select":
        k("invalid", l), e = i = n = null;
        for (a in u)
          if (u.hasOwnProperty(a) && (c = u[a], c != null))
            switch (a) {
              case "value":
                n = c;
                break;
              case "defaultValue":
                i = c;
                break;
              case "multiple":
                e = c;
              default:
                yl(l, t, a, c, u, null);
            }
        t = n, u = i, l.multiple = !!e, t != null ? Ne(l, !!e, t, !1) : u != null && Ne(l, !!e, u, !0);
        return;
      case "textarea":
        k("invalid", l), n = a = e = null;
        for (i in u)
          if (u.hasOwnProperty(i) && (c = u[i], c != null))
            switch (i) {
              case "value":
                e = c;
                break;
              case "defaultValue":
                a = c;
                break;
              case "children":
                n = c;
                break;
              case "dangerouslySetInnerHTML":
                if (c != null) throw Error(r(91));
                break;
              default:
                yl(l, t, i, c, u, null);
            }
        us(l, e, a, n);
        return;
      case "option":
        for (f in u)
          if (u.hasOwnProperty(f) && (e = u[f], e != null))
            switch (f) {
              case "selected":
                l.selected = e && typeof e != "function" && typeof e != "symbol";
                break;
              default:
                yl(l, t, f, e, u, null);
            }
        return;
      case "dialog":
        k("beforetoggle", l), k("toggle", l), k("cancel", l), k("close", l);
        break;
      case "iframe":
      case "object":
        k("load", l);
        break;
      case "video":
      case "audio":
        for (e = 0; e < Wa.length; e++)
          k(Wa[e], l);
        break;
      case "image":
        k("error", l), k("load", l);
        break;
      case "details":
        k("toggle", l);
        break;
      case "embed":
      case "source":
      case "link":
        k("error", l), k("load", l);
      case "area":
      case "base":
      case "br":
      case "col":
      case "hr":
      case "keygen":
      case "meta":
      case "param":
      case "track":
      case "wbr":
      case "menuitem":
        for (y in u)
          if (u.hasOwnProperty(y) && (e = u[y], e != null))
            switch (y) {
              case "children":
              case "dangerouslySetInnerHTML":
                throw Error(r(137, t));
              default:
                yl(l, t, y, e, u, null);
            }
        return;
      default:
        if (lc(t)) {
          for (S in u)
            u.hasOwnProperty(S) && (e = u[S], e !== void 0 && Pf(
              l,
              t,
              S,
              e,
              u,
              void 0
            ));
          return;
        }
    }
    for (c in u)
      u.hasOwnProperty(c) && (e = u[c], e != null && yl(l, t, c, e, u, null));
  }
  var Nm = {};
  function Dm(l, t, u, e) {
    switch (t) {
      case "div":
      case "span":
      case "svg":
      case "path":
      case "a":
      case "g":
      case "p":
      case "li":
        break;
      case "input":
        var a = null, n = null, i = null, c = null, f = null, y = null, S = null;
        for (h in u) {
          var E = u[h];
          if (u.hasOwnProperty(h) && E != null)
            switch (h) {
              case "checked":
                break;
              case "value":
                break;
              case "defaultValue":
                f = E;
              default:
                e.hasOwnProperty(h) || yl(l, t, h, null, e, E);
            }
        }
        for (var d in e) {
          var h = e[d];
          if (E = u[d], e.hasOwnProperty(d) && (h != null || E != null))
            switch (d) {
              case "type":
                h !== E && (nl = !0), n = h;
                break;
              case "name":
                h !== E && (nl = !0), a = h;
                break;
              case "checked":
                h !== E && (nl = !0), y = h;
                break;
              case "defaultChecked":
                h !== E && (nl = !0), S = h;
                break;
              case "value":
                h !== E && (nl = !0), i = h;
                break;
              case "defaultValue":
                h !== E && (nl = !0), c = h;
                break;
              case "children":
              case "dangerouslySetInnerHTML":
                if (h != null)
                  throw Error(r(137, t));
                break;
              default:
                h !== E && yl(
                  l,
                  t,
                  d,
                  h,
                  e,
                  E
                );
            }
        }
        ki(
          l,
          i,
          c,
          f,
          y,
          S,
          n,
          a
        );
        return;
      case "select":
        h = i = c = d = null;
        for (n in u)
          if (f = u[n], u.hasOwnProperty(n) && f != null)
            switch (n) {
              case "value":
                break;
              case "multiple":
                h = f;
              default:
                e.hasOwnProperty(n) || yl(
                  l,
                  t,
                  n,
                  null,
                  e,
                  f
                );
            }
        for (a in e)
          if (n = e[a], f = u[a], e.hasOwnProperty(a) && (n != null || f != null))
            switch (a) {
              case "value":
                n !== f && (nl = !0), d = n;
                break;
              case "defaultValue":
                n !== f && (nl = !0), c = n;
                break;
              case "multiple":
                n !== f && (nl = !0), i = n;
              default:
                n !== f && yl(
                  l,
                  t,
                  a,
                  n,
                  e,
                  f
                );
            }
        t = c, u = i, e = h, d != null ? Ne(l, !!u, d, !1) : !!e != !!u && (t != null ? Ne(l, !!u, t, !0) : Ne(l, !!u, u ? [] : "", !1));
        return;
      case "textarea":
        h = d = null;
        for (c in u)
          if (a = u[c], u.hasOwnProperty(c) && a != null && !e.hasOwnProperty(c))
            switch (c) {
              case "value":
                break;
              case "children":
                break;
              default:
                yl(l, t, c, null, e, a);
            }
        for (i in e)
          if (a = e[i], n = u[i], e.hasOwnProperty(i) && (a != null || n != null))
            switch (i) {
              case "value":
                a !== n && (nl = !0), d = a;
                break;
              case "defaultValue":
                a !== n && (nl = !0), h = a;
                break;
              case "children":
                break;
              case "dangerouslySetInnerHTML":
                if (a != null) throw Error(r(91));
                break;
              default:
                a !== n && yl(l, t, i, a, e, n);
            }
        ts(l, d, h);
        return;
      case "option":
        for (var N in u)
          if (d = u[N], u.hasOwnProperty(N) && d != null && !e.hasOwnProperty(N))
            switch (N) {
              case "selected":
                l.selected = !1;
                break;
              default:
                yl(
                  l,
                  t,
                  N,
                  null,
                  e,
                  d
                );
            }
        for (f in e)
          if (d = e[f], h = u[f], e.hasOwnProperty(f) && d !== h && (d != null || h != null))
            switch (f) {
              case "selected":
                d !== h && (nl = !0), l.selected = d && typeof d != "function" && typeof d != "symbol";
                break;
              default:
                yl(
                  l,
                  t,
                  f,
                  d,
                  e,
                  h
                );
            }
        return;
      case "img":
      case "link":
      case "area":
      case "base":
      case "br":
      case "col":
      case "embed":
      case "hr":
      case "keygen":
      case "meta":
      case "param":
      case "source":
      case "track":
      case "wbr":
      case "menuitem":
        for (var M in u)
          d = u[M], u.hasOwnProperty(M) && d != null && !e.hasOwnProperty(M) && yl(l, t, M, null, e, d);
        for (y in e)
          if (d = e[y], h = u[y], e.hasOwnProperty(y) && d !== h && (d != null || h != null))
            switch (y) {
              case "children":
              case "dangerouslySetInnerHTML":
                if (d != null)
                  throw Error(r(137, t));
                break;
              default:
                yl(
                  l,
                  t,
                  y,
                  d,
                  e,
                  h
                );
            }
        return;
      default:
        if (lc(t)) {
          for (var J in u)
            d = u[J], u.hasOwnProperty(J) && d !== void 0 && !e.hasOwnProperty(J) && Pf(
              l,
              t,
              J,
              void 0,
              e,
              d
            );
          for (S in e)
            d = e[S], h = u[S], !e.hasOwnProperty(S) || d === h || d === void 0 && h === void 0 || Pf(
              l,
              t,
              S,
              d,
              e,
              h
            );
          return;
        }
    }
    for (var v in u)
      d = u[v], u.hasOwnProperty(v) && d != null && !e.hasOwnProperty(v) && yl(l, t, v, null, e, d);
    for (E in e)
      d = e[E], h = u[E], !e.hasOwnProperty(E) || d === h || d == null && h == null || yl(l, t, E, d, e, h);
  }
  function s0(l) {
    switch (l) {
      case "css":
      case "script":
      case "font":
      case "img":
      case "image":
      case "input":
      case "link":
        return !0;
      default:
        return !1;
    }
  }
  function Cm() {
    if (typeof performance.getEntriesByType == "function") {
      for (var l = 0, t = 0, u = performance.getEntriesByType("resource"), e = 0; e < u.length; e++) {
        var a = u[e], n = a.transferSize, i = a.initiatorType, c = a.duration;
        if (n && c && s0(i)) {
          for (i = 0, c = a.responseEnd, e += 1; e < u.length; e++) {
            var f = u[e], y = f.startTime;
            if (y > c) break;
            var S = f.transferSize, E = f.initiatorType;
            S && s0(E) && (f = f.responseEnd, i += S * (f < c ? 1 : (c - y) / (f - y)));
          }
          if (--e, t += 8 * (n + i) / (a.duration / 1e3), l++, 10 < l) break;
        }
      }
      if (0 < l) return t / l / 1e6;
    }
    return navigator.connection && (l = navigator.connection.downlink, typeof l == "number") ? l : 5;
  }
  var lo = null, to = null;
  function ka(l) {
    return l.nodeType === 9 ? l : l.ownerDocument;
  }
  function d0(l) {
    switch (l) {
      case "http://www.w3.org/2000/svg":
        return 1;
      case "http://www.w3.org/1998/Math/MathML":
        return 2;
      default:
        return 0;
    }
  }
  function r0(l, t) {
    if (l === 0)
      switch (t) {
        case "svg":
          return 1;
        case "math":
          return 2;
        default:
          return 0;
      }
    return l === 1 && t === "foreignObject" ? 0 : l;
  }
  function v0(l, t, u, e) {
    return u = ka(
      u
    ).createElement(l), u[Vl] = e, u[ut] = t, wl(u, l, t), Bl(u), u;
  }
  function uo(l, t) {
    return l === "textarea" || l === "noscript" || typeof t.children == "string" || typeof t.children == "number" || typeof t.children == "bigint" || typeof t.dangerouslySetInnerHTML == "object" && t.dangerouslySetInnerHTML !== null && t.dangerouslySetInnerHTML.__html != null;
  }
  var eo = null;
  function Um() {
    var l = window.event;
    return l && l.type === "popstate" ? l === eo ? !1 : (eo = l, !0) : (eo = null, !1);
  }
  var ao = typeof setTimeout == "function" ? setTimeout : void 0, Mm = typeof clearTimeout == "function" ? clearTimeout : void 0, y0 = typeof Promise == "function" ? Promise : void 0, m0 = typeof requestAnimationFrame == "function" ? requestAnimationFrame : ao, pm = typeof queueMicrotask == "function" ? queueMicrotask : typeof y0 < "u" ? function(l) {
    return y0.resolve(null).then(l).catch(Rm);
  } : ao;
  function Rm(l) {
    setTimeout(function() {
      throw l;
    });
  }
  function Vu(l) {
    return l === "head";
  }
  function h0(l, t) {
    var u = t, e = 0;
    do {
      var a = u.nextSibling;
      if (l.removeChild(u), a && a.nodeType === 8)
        if (u = a.data, u === "/$" || u === "/&") {
          if (e === 0) {
            l.removeChild(a), sa(t);
            return;
          }
          e--;
        } else if (u === "$" || u === "$?" || u === "$~" || u === "$!" || u === "&")
          e++;
        else if (u === "html")
          vo(
            l.ownerDocument.documentElement
          );
        else if (u === "head") {
          u = l.ownerDocument.head, vo(u);
          for (var n = u.firstChild; n; ) {
            var i = n.nextSibling, c = n.nodeName;
            n[ha] || c === "SCRIPT" || c === "STYLE" || c === "LINK" && n.rel.toLowerCase() === "stylesheet" || u.removeChild(n), n = i;
          }
        } else
          u === "body" && vo(l.ownerDocument.body);
      u = a;
    } while (u);
    sa(t);
  }
  function g0(l, t) {
    var u = l;
    l = 0;
    do {
      var e = u.nextSibling;
      if (u.nodeType === 1 ? t ? (u._stashedDisplay = u.style.display, u.style.display = "none") : (u.style.display = u._stashedDisplay || "", u.getAttribute("style") === "" && u.removeAttribute("style")) : u.nodeType === 3 && (t ? (u._stashedText = u.nodeValue, u.nodeValue = "") : u.nodeValue = u._stashedText || ""), e && e.nodeType === 8)
        if (u = e.data, u === "/$") {
          if (l === 0) break;
          l--;
        } else
          u !== "$" && u !== "$?" && u !== "$~" && u !== "$!" || l++;
      u = e;
    } while (u);
  }
  function S0(l, t, u) {
    if (t = CSS.escape(t) !== t ? "r-" + btoa(t).replace(/=/g, "") : t, l.style.viewTransitionName = t, u != null && (l.style.viewTransitionClass = u), u = getComputedStyle(l), u.display === "inline") {
      if (t = l.getClientRects(), t.length === 1) var e = 1;
      else
        for (var a = e = 0; a < t.length; a++) {
          var n = t[a];
          0 < n.width && 0 < n.height && e++;
        }
      e === 1 && (l = l.style, l.display = t.length === 1 ? "inline-block" : "block", l.marginTop = "-" + u.paddingTop, l.marginBottom = "-" + u.paddingBottom);
    }
  }
  function b0(l, t) {
    l = l.style, t = t.style;
    var u = t != null ? t.hasOwnProperty("viewTransitionName") ? t.viewTransitionName : t.hasOwnProperty("view-transition-name") ? t["view-transition-name"] : null : null;
    l.viewTransitionName = u == null || typeof u == "boolean" ? "" : ("" + u).trim(), u = t != null ? t.hasOwnProperty("viewTransitionClass") ? t.viewTransitionClass : t.hasOwnProperty("view-transition-class") ? t["view-transition-class"] : null : null, l.viewTransitionClass = u == null || typeof u == "boolean" ? "" : ("" + u).trim(), l.display === "inline-block" && (t == null ? l.display = l.margin = "" : (u = t.display, l.display = u == null || typeof u == "boolean" ? "" : u, u = t.margin, u != null ? l.margin = u : (u = t.hasOwnProperty("marginTop") ? t.marginTop : t["margin-top"], l.marginTop = u == null || typeof u == "boolean" ? "" : u, t = t.hasOwnProperty("marginBottom") ? t.marginBottom : t["margin-bottom"], l.marginBottom = t == null || typeof t == "boolean" ? "" : t)));
  }
  function Hm(l, t, u) {
    return u = u.ownerDocument.defaultView, {
      rect: l,
      abs: t.position === "absolute" || t.position === "fixed",
      clip: t.clipPath !== "none" || t.overflow !== "visible" || t.filter !== "none" || t.mask !== "none" || t.mask !== "none" || t.borderRadius !== "0px",
      view: 0 <= l.bottom && 0 <= l.right && l.top <= u.innerHeight && l.left <= u.innerWidth
    };
  }
  function no(l) {
    var t = l.getBoundingClientRect(), u = getComputedStyle(l);
    return Hm(t, u, l);
  }
  function jm(l) {
    return l.documentElement.clientHeight;
  }
  function Ym(l) {
    this.addEventListener("load", l), this.addEventListener("error", l);
  }
  function qm(l, t, u, e, a, n, i, c, f) {
    var y = t.nodeType === 9 ? t : t.ownerDocument;
    try {
      var S = y.startViewTransition({
        update: function() {
          var d = y.defaultView, h = d.navigation && d.navigation.transition, N = y.fonts.status;
          e();
          var M = [];
          if (N === "loaded" && (jm(y), y.fonts.status === "loading" && M.push(y.fonts.ready)), N = M.length, l !== null)
            for (var J = l.suspenseyImages, v = 0, o = 0; o < J.length; o++) {
              var m = J[o];
              if (!m.complete) {
                var T = m.getBoundingClientRect();
                if (0 < T.bottom && 0 < T.right && T.top < d.innerHeight && T.left < d.innerWidth) {
                  if (v += X0(m), v > Mi) {
                    M.length = N;
                    break;
                  }
                  m = new Promise(
                    Ym.bind(m)
                  ), M.push(m);
                }
              }
            }
          if (0 < M.length)
            return d = Promise.race([
              Promise.all(M),
              new Promise(function(U) {
                return setTimeout(U, 500);
              })
            ]).then(a, a), (h ? Promise.allSettled([h.finished, d]) : d).then(n, n);
          if (a(), h)
            return h.finished.then(
              n,
              n
            );
          n();
        },
        types: u
      });
      y.__reactViewTransition = S;
      var E = [];
      return S.ready.then(
        function() {
          for (var d = y.documentElement.getAnimations({
            subtree: !0
          }), h = 0; h < d.length; h++) {
            var N = d[h], M = N.effect, J = M.pseudoElement;
            if (J != null && J.startsWith("::view-transition")) {
              E.push(N), N = M.getKeyframes();
              for (var v = J = void 0, o = !0, m = 0; m < N.length; m++) {
                var T = N[m], U = T.width;
                if (J === void 0) J = U;
                else if (J !== U) {
                  o = !1;
                  break;
                }
                if (U = T.height, v === void 0) v = U;
                else if (v !== U) {
                  o = !1;
                  break;
                }
                delete T.width, delete T.height, T.transform === "none" && delete T.transform;
              }
              o && J !== void 0 && v !== void 0 && (M.setKeyframes(N), o = getComputedStyle(
                M.target,
                M.pseudoElement
              ), o.width !== J || o.height !== v) && (o = N[0], o.width = J, o.height = v, o = N[N.length - 1], o.width = J, o.height = v, M.setKeyframes(N));
            }
          }
          i();
        },
        function(d) {
          y.__reactViewTransition === S && (y.__reactViewTransition = null);
          try {
            if (typeof d == "object" && d !== null)
              switch (d.name) {
                case "InvalidStateError":
                  (d.message === "View transition was skipped because document visibility state is hidden." || d.message === "Skipping view transition because document visibility state has become hidden." || d.message === "Skipping view transition because viewport size changed." || d.message === "Transition was aborted because of invalid state") && (d = null);
              }
            d !== null && f(d);
          } finally {
            e(), a(), i();
          }
        }
      ), S.finished.finally(function() {
        for (var d = 0; d < E.length; d++)
          E[d].cancel();
        y.__reactViewTransition === S && (y.__reactViewTransition = null), c();
      }), S;
    } catch {
      return e(), a(), i(), null;
    }
  }
  function Se(l, t) {
    this._scope = document.documentElement, this._selector = "::view-transition-" + l + "(" + t + ")";
  }
  Se.prototype.animate = function(l, t) {
    return t = typeof t == "number" ? { duration: t } : W({}, t), t.pseudoElement = this._selector, this._scope.animate(l, t);
  }, Se.prototype.getAnimations = function() {
    for (var l = this._scope, t = this._selector, u = l.getAnimations({ subtree: !0 }), e = [], a = 0; a < u.length; a++) {
      var n = u[a].effect;
      n !== null && n.target === l && n.pseudoElement === t && e.push(u[a]);
    }
    return e;
  }, Se.prototype.getComputedStyle = function() {
    return getComputedStyle(this._scope, this._selector);
  };
  function T0(l) {
    return {
      name: l,
      group: new Se("group", l),
      imagePair: new Se("image-pair", l),
      old: new Se("old", l),
      new: new Se("new", l)
    };
  }
  function Tt(l) {
    this._fragmentFiber = l, this._observers = this._eventListeners = null;
  }
  Tt.prototype.addEventListener = function(l, t, u) {
    var e = null, a = null;
    if (!(u != null && typeof u != "boolean" && (e = u.signal || null, e !== null && e.aborted))) {
      this._eventListeners === null && (this._eventListeners = []);
      var n = this._eventListeners;
      if (_0(n, l, t, u) === -1) {
        var i = this, c = t;
        u != null && typeof u != "boolean" && u.once === !0 && (c = function(f) {
          i.removeEventListener(
            l,
            t,
            u
          ), typeof t == "function" ? t.call(this, f) : t.handleEvent(f);
        }), e !== null && (a = i.removeEventListener.bind(
          i,
          l,
          t,
          u
        ), e.addEventListener("abort", a, { once: !0 }), a = e.removeEventListener.bind(e, "abort", a)), e = aa(u), n.push({
          type: l,
          listener: t,
          optionsOrUseCapture: u,
          attachedListener: c,
          cleanup: a
        }), b(
          this._fragmentFiber.child,
          !1,
          Bm,
          l,
          c,
          e
        );
      }
      this._eventListeners = n;
    }
  };
  function Bm(l, t, u, e) {
    return B(l).addEventListener(
      t,
      u,
      e
    ), !1;
  }
  Tt.prototype.removeEventListener = function(l, t, u) {
    var e = this._eventListeners;
    if (e !== null && (t = _0(
      e,
      l,
      t,
      u
    ), t !== -1)) {
      var a = e[t];
      u = a.attachedListener;
      var n = a.cleanup;
      a = aa(a.optionsOrUseCapture), b(
        this._fragmentFiber.child,
        !1,
        xm,
        l,
        u,
        a
      ), e.splice(t, 1), n !== null && n();
    }
  };
  function xm(l, t, u, e) {
    return B(l).removeEventListener(
      t,
      u,
      e
    ), !1;
  }
  function aa(l) {
    return l != null && typeof l != "boolean" && (l.once === !0 || l.signal instanceof AbortSignal) ? { capture: l.capture, passive: l.passive } : l;
  }
  function E0(l) {
    return l == null ? "c=0" : typeof l == "boolean" ? "c=" + (l ? "1" : "0") : "c=" + (l.capture ? "1" : "0");
  }
  function _0(l, t, u, e) {
    if (l.length === 0) return -1;
    e = E0(e);
    for (var a = 0; a < l.length; a++) {
      var n = l[a];
      if (n.type === t && n.listener === u && E0(n.optionsOrUseCapture) === e)
        return a;
    }
    return -1;
  }
  Tt.prototype.dispatchEvent = function(l) {
    var t = j(
      this._fragmentFiber
    );
    if (t === null) return !0;
    t = B(t);
    var u = this._eventListeners;
    if (u !== null && 0 < u.length || !l.bubbles) {
      var e = t.nodeType === 9 ? t.createComment("") : document.createTextNode("");
      if (u)
        for (var a = 0; a < u.length; a++) {
          var n = u[a];
          e.addEventListener(
            n.type,
            n.attachedListener,
            aa(n.optionsOrUseCapture)
          );
        }
      if (t.appendChild(e), l = e.dispatchEvent(l), u)
        for (a = 0; a < u.length; a++)
          n = u[a], e.removeEventListener(
            n.type,
            n.attachedListener,
            aa(n.optionsOrUseCapture)
          );
      return t.removeChild(e), l;
    }
    return t.dispatchEvent(l);
  }, Tt.prototype.focus = function(l) {
    b(
      this._fragmentFiber.child,
      !0,
      A0,
      l,
      void 0,
      void 0
    );
  };
  function A0(l, t) {
    return l.tag === 6 ? !1 : (l = B(l), Wm(l, t));
  }
  Tt.prototype.focusLast = function(l) {
    var t = [];
    b(
      this._fragmentFiber.child,
      !0,
      io,
      t,
      void 0,
      void 0
    );
    for (var u = t.length - 1; 0 <= u && !A0(t[u], l); u--) ;
  };
  function io(l, t) {
    return t.push(l), !1;
  }
  Tt.prototype.blur = function() {
    var l = j(
      this._fragmentFiber
    );
    l !== null && (l = B(l), l = ka(l).activeElement, l !== null && b(
      this._fragmentFiber.child,
      !1,
      Gm,
      l,
      void 0,
      void 0
    ));
  };
  function Gm(l, t) {
    return l.tag === 6 ? !1 : (l = B(l), l === t || l.contains(t) ? (t.blur(), !0) : !1);
  }
  Tt.prototype.observeUsing = function(l) {
    this._observers === null && (this._observers = /* @__PURE__ */ new Set()), this._observers.add(l), b(
      this._fragmentFiber.child,
      !1,
      Xm,
      l,
      void 0,
      void 0
    );
  };
  function Xm(l, t) {
    return l.tag === 6 || (l = B(l), t.observe(l)), !1;
  }
  Tt.prototype.unobserveUsing = function(l) {
    var t = this._observers;
    if (t !== null && t.has(l)) {
      t.delete(l), b(
        this._fragmentFiber.child,
        !1,
        Qm,
        l,
        void 0,
        void 0
      );
      for (var u = t = 0; u < xt.length; u++) {
        var e = xt[u];
        e.fragmentInstance === this && e.observer === l ? l.unobserve(e.instance) : xt[t++] = e;
      }
      xt.length = t;
    }
  };
  function Qm(l, t) {
    return l.tag === 6 || (l = B(l), t.unobserve(l)), !1;
  }
  var xt = [], co = !1;
  function Vm(l, t, u) {
    xt.push({
      fragmentInstance: l,
      observer: t,
      instance: u
    }), co || (co = !0, Im(function() {
      co = !1;
      var e = xt;
      xt = [];
      for (var a = 0; a < e.length; a++) {
        var n = e[a];
        n.observer.unobserve(n.instance);
      }
    }));
  }
  Tt.prototype.getClientRects = function() {
    var l = [];
    return b(
      this._fragmentFiber.child,
      !1,
      Lm,
      l,
      void 0,
      void 0
    ), l;
  };
  function Lm(l, t) {
    if (l.tag === 6) {
      l = l.stateNode;
      var u = l.ownerDocument.createRange();
      u.selectNodeContents(l), t.push.apply(t, u.getClientRects());
    } else
      l = B(l), t.push.apply(t, l.getClientRects());
    return !1;
  }
  Tt.prototype.getRootNode = function(l) {
    var t = j(
      this._fragmentFiber
    );
    return t === null ? this : B(t).getRootNode(l);
  }, Tt.prototype.compareDocumentPosition = function(l) {
    var t = j(
      this._fragmentFiber
    );
    if (t === null) return Node.DOCUMENT_POSITION_DISCONNECTED;
    var u = [];
    b(
      this._fragmentFiber.child,
      !1,
      io,
      u,
      void 0,
      void 0
    );
    var e = B(t);
    if (u.length === 0) {
      if (u = e, El(this._fragmentFiber)) {
        l: {
          for (t = this._fragmentFiber.return; t !== null; ) {
            if (t.tag === 4) {
              t = t.stateNode.containerInfo;
              break l;
            }
            if (t.tag === 3 || t.tag === 5 || t.tag === 27)
              break;
            t = t.return;
          }
          t = null;
        }
        t != null && (u = t);
      }
      t = this._fragmentFiber;
      var a = e = u.compareDocumentPosition(l);
      return u === l ? a = Node.DOCUMENT_POSITION_CONTAINS : e & Node.DOCUMENT_POSITION_CONTAINED_BY && (u = zl(t)[1], u === null ? a = Node.DOCUMENT_POSITION_PRECEDING : (l = B(u).compareDocumentPosition(
        l
      ), a = l === 0 || l & Node.DOCUMENT_POSITION_FOLLOWING ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING)), a |= Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC;
    }
    t = B(u[0]), a = B(u[u.length - 1]);
    var n = El(this._fragmentFiber) ? t.parentElement : e;
    if (n == null)
      return Node.DOCUMENT_POSITION_DISCONNECTED;
    e = n.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_CONTAINED_BY, n = n.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_CONTAINED_BY;
    var i = t.compareDocumentPosition(l), c = a.compareDocumentPosition(l), f = i & Node.DOCUMENT_POSITION_CONTAINED_BY || c & Node.DOCUMENT_POSITION_CONTAINED_BY;
    return c = e && n && i & Node.DOCUMENT_POSITION_FOLLOWING && c & Node.DOCUMENT_POSITION_PRECEDING, t = e && t === l || n && a === l || f || c ? Node.DOCUMENT_POSITION_CONTAINED_BY : !e && t === l || !n && a === l ? Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC : i, t & Node.DOCUMENT_POSITION_DISCONNECTED || t & Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC || Zm(
      t,
      this._fragmentFiber,
      u[0],
      u[u.length - 1],
      l
    ) ? t : Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC;
  };
  function Zm(l, t, u, e, a) {
    var n = Iu(a);
    if (l & Node.DOCUMENT_POSITION_CONTAINED_BY) {
      if (u = !!n)
        l: {
          for (; n !== null; ) {
            if (n.tag === 7 && (n === t || n.alternate === t)) {
              u = !0;
              break l;
            }
            n = n.return;
          }
          u = !1;
        }
      return u;
    }
    if (l & Node.DOCUMENT_POSITION_CONTAINS) {
      if (n === null)
        return n = a.ownerDocument, a === n || a === n.documentElement || a === n.body;
      l: {
        for (n = t, t = j(t); n !== null; ) {
          if (!(n.tag !== 5 && n.tag !== 3 && n.tag !== 27 || n !== t && n.alternate !== t)) {
            n = !0;
            break l;
          }
          n = n.return;
        }
        n = !1;
      }
      return n;
    }
    return l & Node.DOCUMENT_POSITION_PRECEDING ? ((t = !!n) && !(t = n === u) && (t = $l(
      u,
      n,
      Il
    ), t === null ? t = !1 : (b(
      t,
      !0,
      _l,
      n,
      u
    ), n = Yl, Yl = null, t = n !== null)), t) : l & Node.DOCUMENT_POSITION_FOLLOWING ? ((t = !!n) && !(t = n === e) && (t = $l(
      e,
      n,
      Il
    ), t === null ? t = !1 : (b(
      t,
      !0,
      ft,
      n,
      e
    ), n = Yl, il = Yl = null, t = n !== null)), t) : !1;
  }
  function z0(l, t) {
    var u = l.ownerDocument.createRange();
    u.selectNodeContents(l), l = u.getBoundingClientRect(), window.scrollTo(
      window.scrollX + l.left,
      t ? window.scrollY + l.top : window.scrollY + l.bottom - window.innerHeight
    );
  }
  Tt.prototype.scrollIntoView = function(l) {
    if (typeof l == "object") throw Error(r(566));
    var t = [];
    b(
      this._fragmentFiber.child,
      !1,
      io,
      t,
      void 0,
      void 0
    );
    var u = l !== !1;
    if (t.length === 0) {
      var e = zl(
        this._fragmentFiber
      );
      if (e = u ? e[1] || e[0] || j(this._fragmentFiber) : e[0] || e[1], e === null) return;
      if (e.tag === 6) {
        l = B(e), z0(l, u);
        return;
      }
      if (e = B(e), e.nodeType !== 9) {
        if (e.nodeType === 11) {
          u = "host" in e ? e.host : null, u !== null && u.scrollIntoView(l);
          return;
        }
        e.scrollIntoView(l);
      }
    }
    for (e = u ? t.length - 1 : 0; e !== (u ? -1 : t.length); ) {
      var a = t[e];
      a.tag === 6 ? (a = B(a), z0(a, u)) : B(a).scrollIntoView(l), e += u ? -1 : 1;
    }
  };
  function Km(l, t) {
    return l = B(l), O0(l, t), !1;
  }
  function O0(l, t) {
    l.reactFragments == null && (l.reactFragments = /* @__PURE__ */ new Set()), l.reactFragments.add(t);
  }
  function N0(l, t) {
    var u = t._eventListeners;
    if (u !== null)
      for (var e = 0; e < u.length; e++) {
        var a = u[e];
        l.addEventListener(
          a.type,
          a.attachedListener,
          aa(a.optionsOrUseCapture)
        );
      }
    l.nodeType !== 3 && (u = t._observers, u !== null && u.forEach(function(n) {
      for (var i = 0, c = 0; c < xt.length; c++) {
        var f = xt[c];
        (f.fragmentInstance !== t || f.observer !== n || f.instance !== l) && (xt[i++] = f);
      }
      xt.length = i, n.observe(l);
    }), O0(l, t));
  }
  function Jm(l, t) {
    var u = t._eventListeners;
    if (u !== null)
      for (var e = 0; e < u.length; e++) {
        var a = u[e];
        l.removeEventListener(
          a.type,
          a.attachedListener,
          aa(a.optionsOrUseCapture)
        );
      }
    l.nodeType !== 3 && (u = t._observers, u !== null && u.forEach(function(n) {
      typeof n.rootMargin == "string" ? Vm(
        t,
        n,
        l
      ) : n.unobserve(l);
    }), l.reactFragments != null && l.reactFragments.delete(t));
  }
  function fo(l) {
    var t = l.firstChild;
    for (t && t.nodeType === 10 && (t = t.nextSibling); t; ) {
      var u = t;
      switch (t = t.nextSibling, u.nodeName) {
        case "HTML":
        case "HEAD":
        case "BODY":
          fo(u), Sn(u);
          continue;
        case "SCRIPT":
        case "STYLE":
          continue;
        case "LINK":
          if (u.rel.toLowerCase() === "stylesheet") continue;
      }
      l.removeChild(u);
    }
  }
  function wm(l, t, u, e) {
    for (; l.nodeType === 1; ) {
      var a = u;
      if (l.nodeName.toLowerCase() !== t.toLowerCase()) {
        if (!e && (l.nodeName !== "INPUT" || l.type !== "hidden"))
          break;
      } else if (e) {
        if (!l[ha])
          switch (t) {
            case "meta":
              if (!l.hasAttribute("itemprop")) break;
              return l;
            case "link":
              if (n = l.getAttribute("rel"), n === "stylesheet" && l.hasAttribute("data-precedence"))
                break;
              if (n !== a.rel || l.getAttribute("href") !== (a.href == null || a.href === "" ? null : a.href) || l.getAttribute("crossorigin") !== (a.crossOrigin == null ? null : a.crossOrigin) || l.getAttribute("title") !== (a.title == null ? null : a.title))
                break;
              return l;
            case "style":
              if (l.hasAttribute("data-precedence")) break;
              return l;
            case "script":
              if (n = l.getAttribute("src"), (n !== (a.src == null ? null : a.src) || l.getAttribute("type") !== (a.type == null ? null : a.type) || l.getAttribute("crossorigin") !== (a.crossOrigin == null ? null : a.crossOrigin)) && n && l.hasAttribute("async") && !l.hasAttribute("itemprop"))
                break;
              return l;
            default:
              return l;
          }
      } else if (t === "input" && l.type === "hidden") {
        var n = a.name == null ? null : "" + a.name;
        if (a.type === "hidden" && l.getAttribute("name") === n)
          return l;
      } else return l;
      if (l = Mt(l.nextSibling), l === null) break;
    }
    return null;
  }
  function Fm(l, t, u) {
    if (t === "") return null;
    for (; l.nodeType !== 3; )
      if ((l.nodeType !== 1 || l.nodeName !== "INPUT" || l.type !== "hidden") && !u || (l = Mt(l.nextSibling), l === null)) return null;
    return l;
  }
  function D0(l, t) {
    for (; l.nodeType !== 8; )
      if ((l.nodeType !== 1 || l.nodeName !== "INPUT" || l.type !== "hidden") && !t || (l = Mt(l.nextSibling), l === null)) return null;
    return l;
  }
  function oo(l) {
    return l.data === "$?" || l.data === "$~";
  }
  function so(l) {
    return l.data === "$!" || l.data === "$?" && l.ownerDocument.readyState !== "loading";
  }
  function $m(l, t) {
    var u = l.ownerDocument;
    if (l.data === "$~") l._reactRetry = t;
    else if (l.data !== "$?" || u.readyState !== "loading")
      t();
    else {
      var e = function() {
        t(), u.removeEventListener("DOMContentLoaded", e);
      };
      u.addEventListener("DOMContentLoaded", e), l._reactRetry = e;
    }
  }
  function Mt(l) {
    for (; l != null; l = l.nextSibling) {
      var t = l.nodeType;
      if (t === 1 || t === 3) break;
      if (t === 8) {
        if (t = l.data, t === "$" || t === "$!" || t === "$?" || t === "$~" || t === "&" || t === "F!" || t === "F")
          break;
        if (t === "/$" || t === "/&") return null;
      }
    }
    return l;
  }
  var ro = null;
  function C0(l) {
    l = l.nextSibling;
    for (var t = 0; l; ) {
      if (l.nodeType === 8) {
        var u = l.data;
        if (u === "/$" || u === "/&") {
          if (t === 0)
            return Mt(l.nextSibling);
          t--;
        } else
          u !== "$" && u !== "$!" && u !== "$?" && u !== "$~" && u !== "&" || t++;
      }
      l = l.nextSibling;
    }
    return null;
  }
  function U0(l) {
    l = l.previousSibling;
    for (var t = 0; l; ) {
      if (l.nodeType === 8) {
        var u = l.data;
        if (u === "$" || u === "$!" || u === "$?" || u === "$~" || u === "&") {
          if (t === 0) return l;
          t--;
        } else u !== "/$" && u !== "/&" || t++;
      }
      l = l.previousSibling;
    }
    return null;
  }
  function Wm(l, t) {
    function u() {
      e = !0;
    }
    if (l.ownerDocument.activeElement === l) return !0;
    var e = !1;
    try {
      l.ownerDocument.addEventListener("focus", u, !0), (l.focus || HTMLElement.prototype.focus).call(l, t);
    } finally {
      l.ownerDocument.removeEventListener("focus", u, !0);
    }
    return e;
  }
  function Im(l) {
    m0(function() {
      m0(function(t) {
        return l(t);
      });
    });
  }
  function M0(l, t, u) {
    switch (t = ka(u), l) {
      case "html":
        if (l = t.documentElement, !l) throw Error(r(452));
        return l;
      case "head":
        if (l = t.head, !l) throw Error(r(453));
        return l;
      case "body":
        if (l = t.body, !l) throw Error(r(454));
        return l;
      default:
        throw Error(r(451));
    }
  }
  function p0(l, t, u) {
    for (var e in u) {
      var a = u[e];
      u.hasOwnProperty(e) && a != null && yl(l, t, e, null, Nm, a);
    }
    u.dangerouslySetInnerHTML != null && (l.textContent = ""), l.onclick === Vt && (l.onclick = null), Sn(l);
  }
  function vo(l) {
    for (var t = l.attributes; t.length; )
      l.removeAttributeNode(t[0]);
    Sn(l);
  }
  var pt = /* @__PURE__ */ new Map(), R0 = /* @__PURE__ */ new Set();
  function Pa(l) {
    if (typeof l.getRootNode == "function") {
      var t = l.getRootNode();
      if (t.nodeType === 9 || t.nodeType === 11) return t;
    }
    return l.nodeType === 9 ? l : l.ownerDocument;
  }
  var gu = L.d;
  L.d = {
    f: km,
    r: Pm,
    D: lh,
    C: th,
    L: uh,
    m: eh,
    X: nh,
    S: ah,
    M: ih
  };
  function km() {
    var l = gu.f(), t = Ei();
    return l || t;
  }
  function Pm(l) {
    var t = Ae(l);
    t !== null && t.tag === 5 && t.type === "form" ? jd(t) : gu.r(l);
  }
  var na = typeof document > "u" ? null : document;
  function H0(l, t, u) {
    var e = na;
    if (e && typeof t == "string" && t) {
      var a = At(t);
      a = 'link[rel="' + l + '"][href="' + a + '"]', typeof u == "string" && (a += '[crossorigin="' + u + '"]'), R0.has(a) || (R0.add(a), l = { rel: l, crossOrigin: u, href: t }, e.querySelector(a) === null && (t = e.createElement("link"), wl(t, "link", l), Bl(t), e.head.appendChild(t)));
    }
  }
  function lh(l) {
    gu.D(l), H0("dns-prefetch", l, null);
  }
  function th(l, t) {
    gu.C(l, t), H0("preconnect", l, t);
  }
  function uh(l, t, u) {
    gu.L(l, t, u);
    var e = na;
    if (e && l && t) {
      var a = 'link[rel="preload"][as="' + At(t) + '"]';
      t === "image" && u && u.imageSrcSet ? (a += '[imagesrcset="' + At(
        u.imageSrcSet
      ) + '"]', typeof u.imageSizes == "string" && (a += '[imagesizes="' + At(
        u.imageSizes
      ) + '"]')) : a += '[href="' + At(l) + '"]';
      var n = a;
      switch (t) {
        case "style":
          n = ia(l);
          break;
        case "script":
          n = ca(l);
      }
      if (!(pt.has(n) || (l = W(
        {
          rel: "preload",
          href: t === "image" && u && u.imageSrcSet ? void 0 : l,
          as: t
        },
        u
      ), pt.set(n, l), e.querySelector(a) !== null || t === "style" && e.querySelector(ln(n)) || t === "script" && e.querySelector(tn(n))))) {
        var i = e.createElement("link");
        wl(i, "link", l), t === "style" && (i[gn] = !0, i.onload = i.onerror = function() {
          Jo(i);
        }), Bl(i), e.head.appendChild(i);
      }
    }
  }
  function eh(l, t) {
    gu.m(l, t);
    var u = na;
    if (u && l) {
      var e = t && typeof t.as == "string" ? t.as : "script", a = 'link[rel="modulepreload"][as="' + At(e) + '"][href="' + At(l) + '"]', n = a;
      switch (e) {
        case "audioworklet":
        case "paintworklet":
        case "serviceworker":
        case "sharedworker":
        case "worker":
        case "script":
          n = ca(l);
      }
      if (!pt.has(n) && (l = W({ rel: "modulepreload", href: l }, t), pt.set(n, l), u.querySelector(a) === null)) {
        switch (e) {
          case "audioworklet":
          case "paintworklet":
          case "serviceworker":
          case "sharedworker":
          case "worker":
          case "script":
            if (u.querySelector(tn(n)))
              return;
        }
        e = u.createElement("link"), wl(e, "link", l), Bl(e), u.head.appendChild(e);
      }
    }
  }
  function ah(l, t, u) {
    gu.S(l, t, u);
    var e = na;
    if (e && l) {
      var a = ze(e).hoistableStyles, n = ia(l);
      t = t || "default";
      var i = a.get(n);
      if (!i) {
        var c = { loading: 0, preload: null };
        if (i = e.querySelector(
          ln(n)
        ))
          c.loading = 5;
        else {
          l = W(
            { rel: "stylesheet", href: l, "data-precedence": t },
            u
          ), (u = pt.get(n)) && yo(l, u);
          var f = i = e.createElement("link");
          Bl(f), wl(f, "link", l), f._p = new Promise(function(y, S) {
            f.onload = y, f.onerror = S;
          }), f.addEventListener("load", function() {
            c.loading |= 1;
          }), f.addEventListener("error", function() {
            c.loading |= 2;
          }), c.loading |= 4, Ci(i, t, e);
        }
        i = {
          type: "stylesheet",
          instance: i,
          count: 1,
          state: c
        }, a.set(n, i);
      }
    }
  }
  function nh(l, t) {
    gu.X(l, t);
    var u = na;
    if (u && l) {
      var e = ze(u).hoistableScripts, a = ca(l), n = e.get(a);
      n || (n = u.querySelector(tn(a)), n || (l = W({ src: l, async: !0 }, t), (t = pt.get(a)) && mo(l, t), n = u.createElement("script"), Bl(n), wl(n, "link", l), u.head.appendChild(n)), n = {
        type: "script",
        instance: n,
        count: 1,
        state: null
      }, e.set(a, n));
    }
  }
  function ih(l, t) {
    gu.M(l, t);
    var u = na;
    if (u && l) {
      var e = ze(u).hoistableScripts, a = ca(l), n = e.get(a);
      n || (n = u.querySelector(tn(a)), n || (l = W({ src: l, async: !0, type: "module" }, t), (t = pt.get(a)) && mo(l, t), n = u.createElement("script"), Bl(n), wl(n, "link", l), u.head.appendChild(n)), n = {
        type: "script",
        instance: n,
        count: 1,
        state: null
      }, e.set(a, n));
    }
  }
  function j0(l, t, u, e) {
    var a = (a = bu.current) ? Pa(a) : null;
    if (!a) throw Error(r(446));
    switch (l) {
      case "meta":
      case "title":
        return null;
      case "style":
        return typeof u.precedence == "string" && typeof u.href == "string" ? (u = ia(u.href), t = ze(
          a
        ).hoistableStyles, e = t.get(u), e || (e = {
          type: "style",
          instance: null,
          count: 0,
          state: null
        }, t.set(u, e)), e) : { type: "void", instance: null, count: 0, state: null };
      case "link":
        if (u.rel === "stylesheet" && typeof u.href == "string" && typeof u.precedence == "string") {
          l = ia(u.href);
          var n = ze(
            a
          ).hoistableStyles, i = n.get(l);
          if (i || (a = a.ownerDocument || a, i = {
            type: "stylesheet",
            instance: null,
            count: 0,
            state: { loading: 0, preload: null }
          }, n.set(l, i), (n = a.querySelector(
            ln(l)
          )) ? n._p || (i.instance = n, i.state.loading = 5) : (n = pt.get(l), n || (n = {
            rel: "preload",
            as: "style",
            href: u.href,
            crossOrigin: u.crossOrigin,
            integrity: u.integrity,
            media: u.media,
            hrefLang: u.hrefLang,
            referrerPolicy: u.referrerPolicy
          }, pt.set(l, n)), ch(
            a,
            l,
            n,
            i.state
          ))), t && e === null)
            throw Error(r(528, ""));
          return i;
        }
        if (t && e !== null)
          throw Error(r(529, ""));
        return null;
      case "script":
        return t = u.async, u = u.src, typeof u == "string" && t && typeof t != "function" && typeof t != "symbol" ? (u = ca(u), t = ze(
          a
        ).hoistableScripts, e = t.get(u), e || (e = {
          type: "script",
          instance: null,
          count: 0,
          state: null
        }, t.set(u, e)), e) : { type: "void", instance: null, count: 0, state: null };
      default:
        throw Error(r(444, l));
    }
  }
  function ia(l) {
    return 'href="' + At(l) + '"';
  }
  function ln(l) {
    return 'link[rel="stylesheet"][' + l + "]";
  }
  function Y0(l) {
    return W({}, l, {
      "data-precedence": l.precedence,
      precedence: null
    });
  }
  function ch(l, t, u, e) {
    if (t = l.querySelector(
      'link[rel="preload"][as="style"][' + t + "]"
    )) {
      if (t[gn] !== !0) {
        e.loading = 1;
        return;
      }
    } else
      t = l.createElement("link"), t[gn] = !0, t.onload = t.onerror = Jo.bind(null, t), wl(t, "link", u), Bl(t), l.head.appendChild(t);
    e.preload = t, t.addEventListener("load", function() {
      return e.loading |= 1;
    }), t.addEventListener("error", function() {
      return e.loading |= 2;
    });
  }
  function ca(l) {
    return '[src="' + At(l) + '"]';
  }
  function tn(l) {
    return "script[async]" + l;
  }
  function q0(l, t, u) {
    if (t.count++, t.instance === null)
      switch (t.type) {
        case "style":
          var e = l.querySelector(
            'style[data-href~="' + At(u.href) + '"]'
          );
          if (e)
            return t.instance = e, Bl(e), e;
          var a = W({}, u, {
            "data-href": u.href,
            "data-precedence": u.precedence,
            href: null,
            precedence: null
          });
          return e = (l.ownerDocument || l).createElement(
            "style"
          ), Bl(e), wl(e, "style", a), Ci(e, u.precedence, l), t.instance = e;
        case "stylesheet":
          a = ia(u.href);
          var n = l.querySelector(
            ln(a)
          );
          if (n)
            return t.state.loading |= 4, t.instance = n, Bl(n), n;
          e = Y0(u), (a = pt.get(a)) && yo(e, a), n = (l.ownerDocument || l).createElement("link"), Bl(n);
          var i = n;
          return i._p = new Promise(function(c, f) {
            i.onload = c, i.onerror = f;
          }), wl(n, "link", e), t.state.loading |= 4, Ci(n, u.precedence, l), t.instance = n;
        case "script":
          return n = ca(u.src), (a = l.querySelector(
            tn(n)
          )) ? (t.instance = a, Bl(a), a) : (e = u, (a = pt.get(n)) && (e = W({}, u), mo(e, a)), l = l.ownerDocument || l, a = l.createElement("script"), Bl(a), wl(a, "link", e), l.head.appendChild(a), t.instance = a);
        case "void":
          return null;
        default:
          throw Error(r(443, t.type));
      }
    else
      t.type === "stylesheet" && (t.state.loading & 4) === 0 && (e = t.instance, t.state.loading |= 4, Ci(e, u.precedence, l));
    return t.instance;
  }
  function Ci(l, t, u) {
    for (var e = u.querySelectorAll(
      'link[rel="stylesheet"][data-precedence],style[data-precedence]'
    ), a = e.length ? e[e.length - 1] : null, n = a, i = 0; i < e.length; i++) {
      var c = e[i];
      if (c.dataset.precedence === t) n = c;
      else if (n !== a) break;
    }
    n ? n.parentNode.insertBefore(l, n.nextSibling) : (t = u.nodeType === 9 ? u.head : u, t.insertBefore(l, t.firstChild));
  }
  function yo(l, t) {
    l.crossOrigin == null && (l.crossOrigin = t.crossOrigin), l.referrerPolicy == null && (l.referrerPolicy = t.referrerPolicy), l.title == null && (l.title = t.title);
  }
  function mo(l, t) {
    l.crossOrigin == null && (l.crossOrigin = t.crossOrigin), l.referrerPolicy == null && (l.referrerPolicy = t.referrerPolicy), l.integrity == null && (l.integrity = t.integrity);
  }
  var Ui = null;
  function B0(l, t, u) {
    if (Ui === null) {
      var e = /* @__PURE__ */ new Map(), a = Ui = /* @__PURE__ */ new Map();
      a.set(u, e);
    } else
      a = Ui, e = a.get(u), e || (e = /* @__PURE__ */ new Map(), a.set(u, e));
    if (e.has(l)) return e;
    for (e.set(l, null), u = u.getElementsByTagName(l), a = 0; a < u.length; a++) {
      var n = u[a];
      if (!(n[ha] || n[Vl] || l === "link" && n.getAttribute("rel") === "stylesheet") && n.namespaceURI !== "http://www.w3.org/2000/svg") {
        var i = n.getAttribute(t) || "";
        i = l + i;
        var c = e.get(i);
        c ? c.push(n) : e.set(i, [n]);
      }
    }
    return e;
  }
  function ho(l, t, u) {
    l = l.ownerDocument || l, l.head.insertBefore(
      u,
      t === "title" ? l.querySelector("head > title") : null
    );
  }
  function fh(l, t, u) {
    if (u === 1 || t.itemProp != null) return !1;
    switch (l) {
      case "meta":
      case "title":
        return !0;
      case "style":
        if (typeof t.precedence != "string" || typeof t.href != "string" || t.href === "")
          break;
        return !0;
      case "link":
        if (typeof t.rel != "string" || typeof t.href != "string" || t.href === "" || t.onLoad || t.onError)
          break;
        switch (t.rel) {
          case "stylesheet":
            return l = t.disabled, typeof t.precedence == "string" && l == null;
          default:
            return !0;
        }
      case "script":
        if (t.async && typeof t.async != "function" && typeof t.async != "symbol" && !t.onLoad && !t.onError && t.src && typeof t.src == "string")
          return !0;
    }
    return !1;
  }
  function x0(l, t) {
    return l === "img" && t.src != null && t.src !== "" && t.onLoad == null && t.loading !== "lazy";
  }
  function G0(l) {
    return !(l.type === "stylesheet" && (l.state.loading & 3) === 0);
  }
  function X0(l) {
    return (l.width || 100) * (l.height || 100) * (typeof devicePixelRatio == "number" ? devicePixelRatio : 1) * 0.25;
  }
  function Q0(l, t) {
    typeof t.decode == "function" && (l.imgCount++, t.complete || (l.imgBytes += X0(t), l.suspenseyImages.push(t)), l = dh.bind(l), t.decode().then(l, l));
  }
  function oh(l, t, u, e) {
    if (u.type === "stylesheet" && (typeof e.media != "string" || matchMedia(e.media).matches !== !1) && (u.state.loading & 4) === 0) {
      if (u.instance === null) {
        var a = ia(e.href), n = t.querySelector(
          ln(a)
        );
        if (n) {
          t = n._p, t !== null && typeof t == "object" && typeof t.then == "function" && (l.count++, l = un.bind(l), t.then(l, l)), u.state.loading |= 4, u.instance = n, Bl(n);
          return;
        }
        n = t.ownerDocument || t, e = Y0(e), (a = pt.get(a)) && yo(e, a), n = n.createElement("link"), Bl(n);
        var i = n;
        i._p = new Promise(function(c, f) {
          i.onload = c, i.onerror = f;
        }), wl(n, "link", e), u.instance = n;
      }
      l.stylesheets === null && (l.stylesheets = /* @__PURE__ */ new Map()), l.stylesheets.set(u, t), (t = u.state.preload) && (u.state.loading & 3) === 0 && (l.count++, u = un.bind(l), t.addEventListener("load", u), t.addEventListener("error", u));
    }
  }
  var Mi = 0;
  function sh(l, t) {
    return l.stylesheets && l.count === 0 && Ri(l, l.stylesheets), 0 < l.count || 0 < l.imgCount ? function(u) {
      var e = setTimeout(function() {
        if (l.stylesheets && Ri(l, l.stylesheets), l.unsuspend) {
          var n = l.unsuspend;
          l.unsuspend = null, n();
        }
      }, 6e4 + t);
      0 < l.imgBytes && Mi === 0 && (Mi = 62500 * Cm());
      var a = setTimeout(
        function() {
          if (l.waitingForImages = !1, l.count === 0 && (l.stylesheets && Ri(l, l.stylesheets), l.unsuspend)) {
            var n = l.unsuspend;
            l.unsuspend = null, n();
          }
        },
        (l.imgBytes > Mi ? 50 : 800) + t
      );
      return l.unsuspend = u, function() {
        l.unsuspend = null, clearTimeout(e), clearTimeout(a);
      };
    } : null;
  }
  function V0(l) {
    if (l.count === 0 && (l.imgCount === 0 || !l.waitingForImages)) {
      if (l.stylesheets) Ri(l, l.stylesheets);
      else if (l.unsuspend) {
        var t = l.unsuspend;
        l.unsuspend = null, t();
      }
    }
  }
  function un() {
    this.count--, V0(this);
  }
  function dh() {
    this.imgCount--, V0(this);
  }
  var pi = null;
  function Ri(l, t) {
    l.stylesheets = null, l.unsuspend !== null && (l.count++, pi = /* @__PURE__ */ new Map(), t.forEach(rh, l), pi = null, un.call(l));
  }
  function rh(l, t) {
    if (!(t.state.loading & 4)) {
      var u = pi.get(l);
      if (u) var e = u.get(null);
      else {
        u = /* @__PURE__ */ new Map(), pi.set(l, u);
        for (var a = l.querySelectorAll(
          "link[data-precedence],style[data-precedence]"
        ), n = 0; n < a.length; n++) {
          var i = a[n];
          (i.nodeName === "LINK" || i.getAttribute("media") !== "not all") && (u.set(i.dataset.precedence, i), e = i);
        }
        e && u.set(null, e);
      }
      a = t.instance, i = a.getAttribute("data-precedence"), n = u.get(i) || e, n === e && u.set(null, a), u.set(i, a), this.count++, e = un.bind(this), a.addEventListener("load", e), a.addEventListener("error", e), n ? n.parentNode.insertBefore(a, n.nextSibling) : (l = l.nodeType === 9 ? l.head : l, l.insertBefore(a, l.firstChild)), t.state.loading |= 4;
    }
  }
  var fa = {
    $$typeof: ql,
    Provider: null,
    Consumer: null,
    _currentValue: uu,
    _currentValue2: uu,
    _threadCount: 0
  };
  function vh(l, t, u, e, a, n, i, c, f) {
    this.tag = 1, this.containerInfo = l, this.pingCache = this.current = this.pendingChildren = null, this.timeoutHandle = -1, this.callbackNode = this.next = this.pendingContext = this.context = this.cancelPendingCommit = null, this.callbackPriority = 0, this.expirationTimes = Fi(-1), this.entangledLanes = this.shellSuspendCounter = this.errorRecoveryDisabledLanes = this.expiredLanes = this.warmLanes = this.pingedLanes = this.suspendedLanes = this.pendingLanes = 0, this.entanglements = Fi(0), this.hiddenUpdates = Fi(null), this.identifierPrefix = e, this.onUncaughtError = a, this.onCaughtError = n, this.onRecoverableError = i, this.pooledCache = null, this.pooledCacheLanes = 0, this.formState = f, this.transitionTypes = null, this.incompleteTransitions = /* @__PURE__ */ new Map();
  }
  function L0(l, t, u, e, a, n, i, c, f, y, S, E) {
    return l = new vh(
      l,
      t,
      u,
      i,
      f,
      y,
      S,
      E,
      c
    ), t = 1, n === !0 && (t |= 24), n = et(3, null, null, t), l.current = n, n.stateNode = l, t = Uc(), t.refCount++, l.pooledCache = t, t.refCount++, n.memoizedState = {
      element: e,
      isDehydrated: u,
      cache: t
    }, Hc(n), l;
  }
  function Z0(l) {
    return l ? (l = je, l) : je;
  }
  function K0(l, t, u, e, a, n) {
    a = Z0(a), e.context === null ? e.context = a : e.pendingContext = a, e = Mu(t), e.payload = { element: u }, n = n === void 0 ? null : n, n !== null && (e.callback = n), u = pu(l, e, t), u !== null && (ct(u, l, t), Ha(u, l, t));
  }
  function J0(l, t) {
    if (l = l.memoizedState, l !== null && l.dehydrated !== null) {
      var u = l.retryLane;
      l.retryLane = u !== 0 && u < t ? u : t;
    }
  }
  function go(l, t) {
    J0(l, t), (l = l.alternate) && J0(l, t);
  }
  function w0(l) {
    if (l.tag === 13 || l.tag === 31) {
      var t = te(l, 67108864);
      t !== null && ct(t, l, 67108864), go(l, 67108864);
    }
  }
  function F0(l) {
    if (l.tag === 13 || l.tag === 31) {
      var t = bt();
      t = $i(t);
      var u = te(l, t);
      u !== null && ct(u, l, t), go(l, t);
    }
  }
  var oa = !0;
  function yh(l, t, u, e) {
    var a = R.T;
    R.T = null;
    var n = L.p;
    try {
      L.p = 2, So(l, t, u, e);
    } finally {
      L.p = n, R.T = a;
    }
  }
  function mh(l, t, u, e) {
    var a = R.T;
    R.T = null;
    var n = L.p;
    try {
      L.p = 8, So(l, t, u, e);
    } finally {
      L.p = n, R.T = a;
    }
  }
  function So(l, t, u, e) {
    if (oa) {
      var a = bo(e);
      if (a === null)
        kf(
          l,
          t,
          e,
          Hi,
          u
        ), W0(l, e);
      else if (gh(
        a,
        l,
        t,
        u,
        e
      ))
        e.stopPropagation();
      else if (W0(l, e), t & 4 && -1 < hh.indexOf(l)) {
        for (; a !== null; ) {
          var n = Ae(a);
          if (n !== null)
            switch (n.tag) {
              case 3:
                if (n = n.stateNode, n.current.memoizedState.isDehydrated) {
                  var i = Wu(n.pendingLanes);
                  if (i !== 0) {
                    var c = n;
                    for (c.pendingLanes |= 2, c.entangledLanes |= 2; i; ) {
                      var f = 1 << 31 - rt(i);
                      c.entanglements[1] |= f, i &= ~f;
                    }
                    kt(n), (ol & 6) === 0 && (Si = st() + 500, $a(0));
                  }
                }
                break;
              case 31:
              case 13:
                c = te(n, 2), c !== null && ct(c, n, 2), Ei(), go(n, 2);
            }
          if (n = bo(e), n === null && kf(
            l,
            t,
            e,
            Hi,
            u
          ), n === a) break;
          a = n;
        }
        a !== null && e.stopPropagation();
      } else
        kf(
          l,
          t,
          e,
          null,
          u
        );
    }
  }
  function bo(l) {
    return l = uc(l), To(l);
  }
  var Hi = null;
  function To(l) {
    if (Hi = null, l = Iu(l), l !== null) {
      var t = w(l);
      if (t === null) l = null;
      else {
        var u = t.tag;
        if (u === 13) {
          if (l = Q(t), l !== null) return l;
          l = null;
        } else if (u === 31) {
          if (l = x(t), l !== null) return l;
          l = null;
        } else if (u === 3) {
          if (t.stateNode.current.memoizedState.isDehydrated)
            return t.tag === 3 ? t.stateNode.containerInfo : null;
          l = null;
        } else t !== l && (l = null);
      }
    }
    return Hi = l, null;
  }
  function $0(l) {
    switch (l) {
      case "beforetoggle":
      case "cancel":
      case "click":
      case "close":
      case "contextmenu":
      case "copy":
      case "cut":
      case "auxclick":
      case "dblclick":
      case "dragend":
      case "dragstart":
      case "drop":
      case "focusin":
      case "focusout":
      case "input":
      case "invalid":
      case "keydown":
      case "keypress":
      case "keyup":
      case "mousedown":
      case "mouseup":
      case "paste":
      case "pause":
      case "play":
      case "pointercancel":
      case "pointerdown":
      case "pointerup":
      case "ratechange":
      case "reset":
      case "seeked":
      case "submit":
      case "toggle":
      case "touchcancel":
      case "touchend":
      case "touchstart":
      case "volumechange":
      case "change":
      case "selectionchange":
      case "textInput":
      case "compositionstart":
      case "compositionend":
      case "compositionupdate":
      case "beforeblur":
      case "afterblur":
      case "beforeinput":
      case "blur":
      case "fullscreenchange":
      case "fullscreenerror":
      case "focus":
      case "hashchange":
      case "popstate":
      case "select":
      case "selectstart":
        return 2;
      case "drag":
      case "dragenter":
      case "dragexit":
      case "dragleave":
      case "dragover":
      case "mousemove":
      case "mouseout":
      case "mouseover":
      case "pointermove":
      case "pointerout":
      case "pointerover":
      case "resize":
      case "scroll":
      case "touchmove":
      case "wheel":
      case "mouseenter":
      case "mouseleave":
      case "pointerenter":
      case "pointerleave":
        return 8;
      case "message":
        switch (Cv()) {
          case jo:
            return 2;
          case Yo:
            return 8;
          case rn:
          case Uv:
            return 32;
          case qo:
            return 268435456;
          default:
            return 32;
        }
      default:
        return 32;
    }
  }
  var Eo = !1, Lu = null, Zu = null, Ku = null, en = /* @__PURE__ */ new Map(), an = /* @__PURE__ */ new Map(), Ju = [], hh = "mousedown mouseup touchcancel touchend touchstart auxclick dblclick pointercancel pointerdown pointerup dragend dragstart drop compositionend compositionstart keydown keypress keyup input textInput copy cut paste click change contextmenu reset".split(
    " "
  );
  function W0(l, t) {
    switch (l) {
      case "focusin":
      case "focusout":
        Lu = null;
        break;
      case "dragenter":
      case "dragleave":
        Zu = null;
        break;
      case "mouseover":
      case "mouseout":
        Ku = null;
        break;
      case "pointerover":
      case "pointerout":
        en.delete(t.pointerId);
        break;
      case "gotpointercapture":
      case "lostpointercapture":
        an.delete(t.pointerId);
    }
  }
  function nn(l, t, u, e, a, n) {
    return l === null || l.nativeEvent !== n ? (l = {
      blockedOn: t,
      domEventName: u,
      eventSystemFlags: e,
      nativeEvent: n,
      targetContainers: [a]
    }, t !== null && (t = Ae(t), t !== null && w0(t)), l) : (l.eventSystemFlags |= e, t = l.targetContainers, a !== null && t.indexOf(a) === -1 && t.push(a), l);
  }
  function gh(l, t, u, e, a) {
    switch (t) {
      case "focusin":
        return Lu = nn(
          Lu,
          l,
          t,
          u,
          e,
          a
        ), !0;
      case "dragenter":
        return Zu = nn(
          Zu,
          l,
          t,
          u,
          e,
          a
        ), !0;
      case "mouseover":
        return Ku = nn(
          Ku,
          l,
          t,
          u,
          e,
          a
        ), !0;
      case "pointerover":
        var n = a.pointerId;
        return en.set(
          n,
          nn(
            en.get(n) || null,
            l,
            t,
            u,
            e,
            a
          )
        ), !0;
      case "gotpointercapture":
        return n = a.pointerId, an.set(
          n,
          nn(
            an.get(n) || null,
            l,
            t,
            u,
            e,
            a
          )
        ), !0;
    }
    return !1;
  }
  function I0(l) {
    var t = Iu(l.target);
    if (t !== null) {
      var u = w(t);
      if (u !== null) {
        if (t = u.tag, t === 13) {
          if (t = Q(u), t !== null) {
            l.blockedOn = t, Lo(l.priority, function() {
              F0(u);
            });
            return;
          }
        } else if (t === 31) {
          if (t = x(u), t !== null) {
            l.blockedOn = t, Lo(l.priority, function() {
              F0(u);
            });
            return;
          }
        } else if (t === 3 && u.stateNode.current.memoizedState.isDehydrated) {
          l.blockedOn = u.tag === 3 ? u.stateNode.containerInfo : null;
          return;
        }
      }
    }
    l.blockedOn = null;
  }
  function ji(l) {
    if (l.blockedOn !== null) return !1;
    for (var t = l.targetContainers; 0 < t.length; ) {
      var u = bo(l.nativeEvent);
      if (u === null) {
        u = l.nativeEvent;
        var e = new u.constructor(
          u.type,
          u
        );
        tc = e, u.target.dispatchEvent(e), tc = null;
      } else
        return t = Ae(u), t !== null && w0(t), l.blockedOn = u, !1;
      t.shift();
    }
    return !0;
  }
  function k0(l, t, u) {
    ji(l) && u.delete(t);
  }
  function Sh() {
    Eo = !1, Lu !== null && ji(Lu) && (Lu = null), Zu !== null && ji(Zu) && (Zu = null), Ku !== null && ji(Ku) && (Ku = null), en.forEach(k0), an.forEach(k0);
  }
  function Yi(l, t) {
    l.blockedOn === t && (l.blockedOn = null, Eo || (Eo = !0, _.unstable_scheduleCallback(
      _.unstable_NormalPriority,
      Sh
    )));
  }
  var qi = null;
  function P0(l) {
    qi !== l && (qi = l, _.unstable_scheduleCallback(
      _.unstable_NormalPriority,
      function() {
        qi === l && (qi = null);
        for (var t = 0; t < l.length; t += 3) {
          var u = l[t], e = l[t + 1], a = l[t + 2];
          if (typeof e != "function") {
            if (To(e || u) === null)
              continue;
            break;
          }
          var n = Ae(u);
          n !== null && (l.splice(t, 3), t -= 3, lf(
            n,
            {
              pending: !0,
              data: a,
              method: u.method,
              action: e
            },
            e,
            a
          ));
        }
      }
    ));
  }
  function sa(l) {
    function t(f) {
      return Yi(f, l);
    }
    Lu !== null && Yi(Lu, l), Zu !== null && Yi(Zu, l), Ku !== null && Yi(Ku, l), en.forEach(t), an.forEach(t);
    for (var u = 0; u < Ju.length; u++) {
      var e = Ju[u];
      e.blockedOn === l && (e.blockedOn = null);
    }
    for (; 0 < Ju.length && (u = Ju[0], u.blockedOn === null); )
      I0(u), u.blockedOn === null && Ju.shift();
    if (u = (l.ownerDocument || l).$$reactFormReplay, u != null)
      for (e = 0; e < u.length; e += 3) {
        var a = u[e], n = u[e + 1], i = a[ut] || null;
        if (typeof n == "function")
          i || P0(u);
        else if (i) {
          var c = null;
          if (n && n.hasAttribute("formAction")) {
            if (a = n, i = n[ut] || null)
              c = i.formAction;
            else if (To(a) !== null) continue;
          } else c = i.action;
          typeof c == "function" ? u[e + 1] = c : (u.splice(e, 3), e -= 3), P0(u);
        }
      }
  }
  function lv() {
    function l(n) {
      n.canIntercept && n.info === "react-transition" && n.intercept({
        handler: function() {
          return new Promise(function(i) {
            return a = i;
          });
        },
        focusReset: "manual",
        scroll: "manual"
      });
    }
    function t() {
      a !== null && (a(), a = null), e || setTimeout(u, 20);
    }
    function u() {
      if (!e && !navigation.transition) {
        var n = navigation.currentEntry;
        n && n.url != null && navigation.navigate(n.url, {
          state: n.getState(),
          info: "react-transition",
          history: "replace"
        });
      }
    }
    if (typeof navigation == "object") {
      var e = !1, a = null;
      return navigation.addEventListener("navigate", l), navigation.addEventListener("navigatesuccess", t), navigation.addEventListener("navigateerror", t), setTimeout(u, 100), function() {
        e = !0, navigation.removeEventListener("navigate", l), navigation.removeEventListener("navigatesuccess", t), navigation.removeEventListener("navigateerror", t), a !== null && (a(), a = null);
      };
    }
  }
  function _o(l) {
    this._internalRoot = l;
  }
  Bi.prototype.render = _o.prototype.render = function(l) {
    var t = this._internalRoot;
    if (t === null) throw Error(r(409));
    var u = t.current, e = bt();
    K0(u, e, l, t, null, null);
  }, Bi.prototype.unmount = _o.prototype.unmount = function() {
    var l = this._internalRoot;
    if (l !== null) {
      this._internalRoot = null;
      var t = l.containerInfo;
      K0(l.current, 2, null, l, null, null), Ei(), t[_e] = null;
    }
  };
  function Bi(l) {
    this._internalRoot = l;
  }
  Bi.prototype.unstable_scheduleHydration = function(l) {
    if (l) {
      var t = Vo();
      l = { blockedOn: null, target: l, priority: t };
      for (var u = 0; u < Ju.length && t !== 0 && t < Ju[u].priority; u++) ;
      Ju.splice(u, 0, l), u === 0 && I0(l);
    }
  };
  var tv = g.version;
  if (tv !== "19.3.1")
    throw Error(
      r(
        527,
        tv,
        "19.3.1"
      )
    );
  L.findDOMNode = function(l) {
    var t = l._reactInternals;
    if (t === void 0)
      throw typeof l.render == "function" ? Error(r(188)) : (l = Object.keys(l).join(","), Error(r(268, l)));
    return l = tl(t), l = l !== null ? p(l) : null, l = l === null ? null : l.stateNode, l;
  };
  var bh = {
    bundleType: 0,
    version: "19.3.1",
    rendererPackageName: "react-dom",
    currentDispatcherRef: R,
    reconcilerVersion: "19.3.1"
  };
  if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u") {
    var xi = __REACT_DEVTOOLS_GLOBAL_HOOK__;
    if (!xi.isDisabled && xi.supportsFiber)
      try {
        va = xi.inject(
          bh
        ), dt = xi;
      } catch {
      }
  }
  return fn.createRoot = function(l, t) {
    if (!D(l)) throw Error(r(299));
    var u = !1, e = "", a = Zd, n = Kd, i = Jd;
    return t != null && (t.unstable_strictMode === !0 && (u = !0), t.identifierPrefix !== void 0 && (e = t.identifierPrefix), t.onUncaughtError !== void 0 && (a = t.onUncaughtError), t.onCaughtError !== void 0 && (n = t.onCaughtError), t.onRecoverableError !== void 0 && (i = t.onRecoverableError)), t = L0(
      l,
      1,
      !1,
      null,
      null,
      u,
      e,
      null,
      a,
      n,
      i,
      lv
    ), l[_e] = t.current, If(l), new _o(t);
  }, fn.hydrateRoot = function(l, t, u) {
    if (!D(l)) throw Error(r(299));
    var e = !1, a = "", n = Zd, i = Kd, c = Jd, f = null;
    return u != null && (u.unstable_strictMode === !0 && (e = !0), u.identifierPrefix !== void 0 && (a = u.identifierPrefix), u.onUncaughtError !== void 0 && (n = u.onUncaughtError), u.onCaughtError !== void 0 && (i = u.onCaughtError), u.onRecoverableError !== void 0 && (c = u.onRecoverableError), u.formState !== void 0 && (f = u.formState)), t = L0(
      l,
      1,
      !0,
      t,
      u ?? null,
      e,
      a,
      f,
      n,
      i,
      c,
      lv
    ), t.context = Z0(null), u = t.current, e = bt(), e = $i(e), a = Mu(e), a.callback = null, pu(u, a, e), u = e, t.current.lanes = u, ma(t, u), kt(t), l[_e] = t.current, If(l), new Bi(t);
  }, fn.version = "19.3.1", fn;
}
var dv;
function ph() {
  if (dv) return Oo.exports;
  dv = 1;
  function _() {
    if (!(typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ > "u" || typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE != "function"))
      try {
        __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(_);
      } catch (g) {
        console.error(g);
      }
  }
  return _(), Oo.exports = Mh(), Oo.exports;
}
var Rh = ph();
const Hh = "kubedeck-settings.json", rv = "https://www.googleapis.com/auth/drive.appdata", da = {
  enabled: !1,
  autoSync: !0,
  customClientId: "",
  lastSyncedAt: null,
  localUpdatedAt: 0,
  remoteUpdatedAt: null,
  driveFileId: null,
  status: "unconfigured",
  lastError: null
}, jh = [
  {
    key: "gridColumns",
    label: "通常動画の列数",
    description: "ホーム画面や検索結果などに並ぶ通常動画グリッドの1行あたり表示列数です（「標準」は YouTube デフォルト）。"
  },
  {
    key: "shortsColumns",
    label: "ショート動画の列数",
    description: "ショート動画グリッドの1行あたり表示列数です（「標準」は YouTube デフォルト）。"
  },
  {
    key: "playlistOrder",
    label: "再生リストの表示順",
    description: "KubeDeck の「再生リスト」デッキ内でドラッグ＆ドロップして並べ替えた再生リストの順序です。"
  },
  {
    key: "collapsedPlaylists",
    label: "再生リストの開閉状態",
    description: "各再生リストのカードを閉じているか開いているかという表示状態です。"
  },
  {
    key: "dummyThumbnails",
    label: "ダミーサムネイル表示（テスト）",
    description: "動画やショート動画のサムネイル画像をテスト用のダミー画像に置き換える切り替え設定です。"
  },
  {
    key: "feedFilter",
    label: "並び替え・フィルタ・NGミュート",
    description: "ホーム等の並び替え設定、登録チャンネルの有無フィルタ、視聴済み・ショート棚・ミックス・メンバー限定・ライブのフィルタ、および NG キーワード・NG チャンネル設定です。"
  },
  {
    key: "collapsedSubscriptionDates",
    label: "登録チャンネル日付の開閉状態",
    description: "登録チャンネル（過去7日間）画面で、日付ごとのセクションを閉じているか開いているかの状態です。"
  },
  {
    key: "subscriptionFolders",
    label: "登録チャンネルのフォルダ分け・同期設定",
    description: "登録チャンネルを分類するフォルダ構成、各フォルダへの割り当て、および YouTube 登録チャンネルとの自動同期・登録解除時の削除設定です。"
  },
  {
    key: "quickAddPlaylistId",
    label: "再生リスト直接登録設定",
    description: "サムネイル左下のアイコンボタンの表示有無と、クリック時に直接登録する再生リストの指定です。"
  },
  {
    key: "showSubscriptionStatusLine",
    label: "登録／未登録ライン表示",
    description: "サムネイルの外側（右側〜下側）に緑（登録チャンネル）／オレンジ（未登録チャンネル）のラインを表示するかどうかです。"
  },
  {
    key: "tagCollection",
    label: "動画タグ・ハッシュタグ管理",
    description: "動画再生時に取得した概要欄の #ハッシュタグ、裏側のバックタグ、ピン留め状態、および自動取得の ON/OFF 設定です。"
  },
  {
    key: "customNotifications",
    label: "カスタム通知設定",
    description: "登録チャンネルごとの通知ON設定、タイトルに指定キーワードを含む動画を必ず通知するキーワード一覧、および既読状態です。"
  },
  {
    key: "hideCreateButton",
    label: "「＋ 作成」ボタンの非表示",
    description: "YouTube ヘッダー右上にある「＋ 作成」ボタンを非表示にするかどうかです。"
  }
], Yh = [
  {
    key: "youtube_playlists_and_history",
    label: "YouTube の再生リスト中身・視聴履歴",
    description: "再生リスト内の動画一覧・タイトル・件数や視聴履歴は YouTube 側ですでに同期されているため、Google Drive には保存しません。"
  },
  {
    key: "pending_reload_tab_id",
    label: "リロード待機タブ ID",
    description: "拡張機能リロード直後に該当タブを再読み込みするための一時的な内部情報であり、端末固有のため除外します。"
  },
  {
    key: "drive_sync_state_and_auth",
    label: "同期状態・認証情報",
    description: "各端末ごとの最終同期時刻・エラー内容・OAuth 2.0 設定・アクセストークンは端末ローカルでのみ管理します。"
  }
], lu = {
  sortMode: "default",
  pinLiveFirst: !0,
  liveFilter: "all",
  subscriptionFilter: "all",
  hideWatched: !1,
  hideShortsShelf: !1,
  hideMixes: !1,
  hideMembersOnly: !1,
  mutedKeywords: [],
  mutedChannels: []
}, Gi = {
  folders: [],
  autoSyncWithYouTube: !0,
  removeUnsubscribedOnSync: !0,
  lastSyncedAt: null,
  presetVersion: 0
}, vv = {
  autoCollect: !0
}, Uo = {
  enabled: !0,
  channelKeys: [],
  keywords: [],
  seenVideoIds: []
}, Pt = {
  gridColumns: 0,
  shortsColumns: 0,
  playlistOrder: [],
  collapsedPlaylists: {},
  dummyThumbnails: !1,
  feedFilter: { ...lu },
  collapsedSubscriptionDates: {},
  subscriptionFolders: { ...Gi, folders: [] },
  quickAddPlaylistEnabled: !0,
  quickAddPlaylistId: "",
  quickAddPlaylistTitle: "",
  showSubscriptionStatusLine: !0,
  tagCollection: { autoCollect: !0, hashtags: [], videoTags: [] },
  customNotifications: { ...Uo, channelKeys: [], keywords: [], seenVideoIds: [] },
  hideCreateButton: !1
}, qh = /* @__PURE__ */ new Set([
  "default",
  "newest",
  "views_desc",
  "views_asc",
  "duration_asc",
  "duration_desc"
]), Bh = /* @__PURE__ */ new Set([
  "all",
  "only",
  "exclude"
]), xh = /* @__PURE__ */ new Set([
  "all",
  "subscribed",
  "unsubscribed"
]);
function Mo(_) {
  if (!Array.isArray(_)) return [];
  const g = /* @__PURE__ */ new Set(), z = [];
  for (const r of _) {
    if (typeof r != "string") continue;
    const D = r.trim();
    if (!D) continue;
    const w = D.toLowerCase();
    g.has(w) || (g.add(w), z.push(D));
  }
  return z;
}
function Gh(_) {
  var w;
  if (!_ || typeof _ != "object")
    return { ...Gi, folders: [] };
  const g = _, z = [], r = /* @__PURE__ */ new Set();
  if (Array.isArray(g.folders))
    for (const Q of g.folders) {
      if (!Q || typeof Q != "object") continue;
      const x = Q, F = typeof x.id == "string" && x.id.trim() ? x.id.trim() : "", tl = typeof x.name == "string" && x.name.trim() ? x.name.trim() : "";
      if (!F || !tl || r.has(F)) continue;
      r.add(F);
      const p = [], b = /* @__PURE__ */ new Set();
      if (Array.isArray(x.channelKeys))
        for (const El of x.channelKeys) {
          if (typeof El != "string") continue;
          const zl = El.split("?")[0].replace(/\/$/, "").trim().toLowerCase();
          !zl || b.has(zl) || (b.add(zl), p.push(zl));
        }
      const j = typeof x.parentId == "string" && x.parentId.trim() ? x.parentId.trim() : null;
      z.push({
        id: F,
        name: tl,
        parentId: j,
        channelKeys: p,
        collapsed: typeof x.collapsed == "boolean" ? x.collapsed : !1
      });
    }
  const D = new Map(z.map((Q) => [Q.id, Q]));
  for (const Q of z) {
    if (!Q.parentId || Q.parentId === Q.id || !D.has(Q.parentId)) {
      Q.parentId = null;
      continue;
    }
    const x = /* @__PURE__ */ new Set([Q.id]);
    let F = Q.parentId;
    for (; F; ) {
      if (x.has(F)) {
        Q.parentId = null;
        break;
      }
      x.add(F), F = ((w = D.get(F)) == null ? void 0 : w.parentId) ?? null;
    }
  }
  return {
    folders: z,
    autoSyncWithYouTube: typeof g.autoSyncWithYouTube == "boolean" ? g.autoSyncWithYouTube : Gi.autoSyncWithYouTube,
    removeUnsubscribedOnSync: typeof g.removeUnsubscribedOnSync == "boolean" ? g.removeUnsubscribedOnSync : Gi.removeUnsubscribedOnSync,
    lastSyncedAt: typeof g.lastSyncedAt == "number" ? g.lastSyncedAt : null,
    presetVersion: typeof g.presetVersion == "number" ? g.presetVersion : 0
  };
}
const yv = 500;
function mv(_) {
  if (!Array.isArray(_)) return [];
  const g = /* @__PURE__ */ new Map();
  for (const r of _) {
    if (!r || typeof r != "object") continue;
    const D = r, w = typeof D.tag == "string" ? D.tag.trim() : "";
    if (!w) continue;
    const Q = w.toLowerCase(), x = typeof D.count == "number" && Number.isFinite(D.count) && D.count > 0 ? Math.floor(D.count) : 1, F = typeof D.lastSeenAt == "number" && Number.isFinite(D.lastSeenAt) ? D.lastSeenAt : Date.now(), tl = D.pinned === !0, p = g.get(Q);
    p ? (p.count += x, p.lastSeenAt = Math.max(p.lastSeenAt, F), tl && (p.pinned = !0)) : g.set(Q, tl ? { tag: w, count: x, lastSeenAt: F, pinned: !0 } : { tag: w, count: x, lastSeenAt: F });
  }
  const z = Array.from(g.values());
  return z.length <= yv ? z : (z.sort((r, D) => !!r.pinned != !!D.pinned ? r.pinned ? -1 : 1 : D.lastSeenAt - r.lastSeenAt), z.slice(0, yv));
}
function Xh(_) {
  if (!_ || typeof _ != "object")
    return {
      autoCollect: vv.autoCollect,
      hashtags: [],
      videoTags: []
    };
  const g = _;
  return {
    autoCollect: typeof g.autoCollect == "boolean" ? g.autoCollect : vv.autoCollect,
    hashtags: mv(g.hashtags),
    videoTags: mv(g.videoTags)
  };
}
const hv = 200;
function Qh(_) {
  if (!_ || typeof _ != "object")
    return {
      enabled: Uo.enabled,
      channelKeys: [],
      keywords: [],
      seenVideoIds: []
    };
  const g = _, z = [], r = /* @__PURE__ */ new Set();
  if (Array.isArray(g.channelKeys))
    for (const Q of g.channelKeys) {
      if (typeof Q != "string") continue;
      const x = Q.split("?")[0].replace(/\/$/, "").trim().toLowerCase();
      !x || r.has(x) || (r.add(x), z.push(x));
    }
  const D = [], w = /* @__PURE__ */ new Set();
  if (Array.isArray(g.seenVideoIds))
    for (const Q of g.seenVideoIds) {
      if (typeof Q != "string") continue;
      const x = Q.trim();
      !x || w.has(x) || (w.add(x), D.push(x));
    }
  return {
    enabled: typeof g.enabled == "boolean" ? g.enabled : Uo.enabled,
    channelKeys: z,
    keywords: Mo(g.keywords),
    seenVideoIds: D.length > hv ? D.slice(D.length - hv) : D
  };
}
function Vh(_) {
  if (!_ || typeof _ != "object")
    return {
      ...lu,
      mutedKeywords: [],
      mutedChannels: []
    };
  const g = _, z = typeof g.sortMode == "string" && qh.has(g.sortMode) ? g.sortMode : lu.sortMode, r = typeof g.liveFilter == "string" && Bh.has(g.liveFilter) ? g.liveFilter : lu.liveFilter, D = typeof g.subscriptionFilter == "string" && xh.has(g.subscriptionFilter) ? g.subscriptionFilter : lu.subscriptionFilter;
  return {
    sortMode: z,
    pinLiveFirst: typeof g.pinLiveFirst == "boolean" ? g.pinLiveFirst : lu.pinLiveFirst,
    liveFilter: r,
    subscriptionFilter: D,
    hideWatched: typeof g.hideWatched == "boolean" ? g.hideWatched : lu.hideWatched,
    hideShortsShelf: typeof g.hideShortsShelf == "boolean" ? g.hideShortsShelf : lu.hideShortsShelf,
    hideMixes: typeof g.hideMixes == "boolean" ? g.hideMixes : lu.hideMixes,
    hideMembersOnly: typeof g.hideMembersOnly == "boolean" ? g.hideMembersOnly : lu.hideMembersOnly,
    mutedKeywords: Mo(g.mutedKeywords),
    mutedChannels: Mo(g.mutedChannels)
  };
}
const gv = "ytc_settings", Sv = "ytc_drive_sync_state", Lh = /* @__PURE__ */ new Set([
  "idle",
  "syncing",
  "synced",
  "error",
  "unconfigured"
]);
function zv() {
  var _;
  return typeof chrome < "u" && !!((_ = chrome.storage) != null && _.local);
}
function bv(_) {
  if (!_ || typeof _ != "object")
    return { ...Pt };
  const g = _, z = g.layout && typeof g.layout == "object" ? g.layout : void 0, r = typeof g.gridColumns == "number" ? g.gridColumns : typeof (z == null ? void 0 : z.gridColumns) == "number" ? z.gridColumns : Pt.gridColumns, D = typeof g.shortsColumns == "number" ? g.shortsColumns : typeof (z == null ? void 0 : z.shortsColumns) == "number" ? z.shortsColumns : Pt.shortsColumns, w = Array.isArray(g.playlistOrder) ? g.playlistOrder.filter((il) => typeof il == "string" && il.length > 0) : [...Pt.playlistOrder], Q = {};
  if (g.collapsedPlaylists && typeof g.collapsedPlaylists == "object" && !Array.isArray(g.collapsedPlaylists))
    for (const [il, _l] of Object.entries(g.collapsedPlaylists))
      typeof _l == "boolean" && (Q[il] = _l);
  const x = typeof g.dummyThumbnails == "boolean" ? g.dummyThumbnails : Pt.dummyThumbnails, F = Vh(g.feedFilter), tl = {};
  if (g.collapsedSubscriptionDates && typeof g.collapsedSubscriptionDates == "object" && !Array.isArray(g.collapsedSubscriptionDates)) {
    const il = Date.now() - 12096e5;
    for (const [_l, ft] of Object.entries(
      g.collapsedSubscriptionDates
    )) {
      if (typeof ft != "boolean") continue;
      const Il = _l.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
      if (Il) {
        const $l = new Date(Number(Il[1]), Number(Il[2]) - 1, Number(Il[3])).getTime();
        if (Number.isFinite($l) && $l < il)
          continue;
      }
      tl[_l] = ft;
    }
  }
  const p = Gh(g.subscriptionFolders), b = typeof g.quickAddPlaylistEnabled == "boolean" ? g.quickAddPlaylistEnabled : Pt.quickAddPlaylistEnabled, j = typeof g.quickAddPlaylistId == "string" ? g.quickAddPlaylistId : Pt.quickAddPlaylistId, El = typeof g.quickAddPlaylistTitle == "string" ? g.quickAddPlaylistTitle : Pt.quickAddPlaylistTitle, zl = typeof g.showSubscriptionStatusLine == "boolean" ? g.showSubscriptionStatusLine : Pt.showSubscriptionStatusLine, Ul = Xh(g.tagCollection), B = Qh(g.customNotifications), Yl = typeof g.hideCreateButton == "boolean" ? g.hideCreateButton : Pt.hideCreateButton;
  return {
    gridColumns: r,
    shortsColumns: D,
    playlistOrder: w,
    collapsedPlaylists: Q,
    dummyThumbnails: x,
    feedFilter: F,
    collapsedSubscriptionDates: tl,
    subscriptionFolders: p,
    quickAddPlaylistEnabled: b,
    quickAddPlaylistId: j,
    quickAddPlaylistTitle: El,
    showSubscriptionStatusLine: zl,
    tagCollection: Ul,
    customNotifications: B,
    hideCreateButton: Yl
  };
}
function Tv(_) {
  if (!_ || typeof _ != "object")
    return { ...da };
  const g = _, z = typeof g.status == "string" && Lh.has(g.status) ? g.status : da.status;
  return {
    enabled: typeof g.enabled == "boolean" ? g.enabled : da.enabled,
    autoSync: typeof g.autoSync == "boolean" ? g.autoSync : da.autoSync,
    customClientId: typeof g.customClientId == "string" ? g.customClientId : da.customClientId,
    lastSyncedAt: typeof g.lastSyncedAt == "number" ? g.lastSyncedAt : null,
    localUpdatedAt: typeof g.localUpdatedAt == "number" ? g.localUpdatedAt : da.localUpdatedAt,
    remoteUpdatedAt: typeof g.remoteUpdatedAt == "number" ? g.remoteUpdatedAt : null,
    driveFileId: typeof g.driveFileId == "string" ? g.driveFileId : null,
    status: z,
    lastError: typeof g.lastError == "string" ? g.lastError : null
  };
}
function Zh(_) {
  if (zv()) {
    const z = (r, D) => {
      D === "local" && r[Sv] && _(Tv(r[Sv].newValue));
    };
    return chrome.storage.onChanged.addListener(z), () => chrome.storage.onChanged.removeListener(z);
  }
  const g = (z) => {
    _(Tv(z.detail));
  };
  return window.addEventListener("ytc-drive-sync-state-updated", g), () => window.removeEventListener("ytc-drive-sync-state-updated", g);
}
function Kh(_) {
  if (zv()) {
    const z = (r, D) => {
      D === "local" && r[gv] && _(bv(r[gv].newValue));
    };
    return chrome.storage.onChanged.addListener(z), () => chrome.storage.onChanged.removeListener(z);
  }
  const g = (z) => {
    _(bv(z.detail));
  };
  return window.addEventListener("ytc-settings-updated", g), () => window.removeEventListener("ytc-settings-updated", g);
}
function Ev(_) {
  return new Promise((g) => {
    chrome.runtime.sendMessage(_, (z) => {
      if (chrome.runtime.lastError) {
        g({
          ok: !1,
          error: chrome.runtime.lastError.message ?? "拡張機能バックグラウンドとの通信に失敗しました。"
        });
        return;
      }
      g(
        z ?? {
          ok: !1,
          error: "バックグラウンドからの応答が空でした。"
        }
      );
    });
  });
}
function Jh(_) {
  switch (_) {
    case "synced":
      return "同期済み";
    case "syncing":
      return "同期中...";
    case "error":
      return "エラー";
    case "unconfigured":
      return "OAuth 未設定";
    case "idle":
    default:
      return "待機中";
  }
}
function _v(_) {
  return !_ || _ <= 0 ? "まだありません" : new Date(_).toLocaleString("ja-JP");
}
function wh(_, g) {
  switch (_) {
    case "gridColumns":
      return g.gridColumns > 0 ? `${g.gridColumns} 列` : "標準";
    case "shortsColumns":
      return g.shortsColumns > 0 ? `${g.shortsColumns} 列` : "標準";
    case "playlistOrder":
      return `${g.playlistOrder.length} 件登録`;
    case "collapsedPlaylists": {
      const z = Object.entries(g.collapsedPlaylists), r = z.filter(([, D]) => D).length;
      return `${z.length} 件記録（閉: ${r}）`;
    }
    case "dummyThumbnails":
      return g.dummyThumbnails ? "オン" : "オフ";
    case "feedFilter": {
      const z = g.feedFilter, r = z.mutedKeywords.length + z.mutedChannels.length, D = (z.liveFilter !== "all" ? 1 : 0) + (z.subscriptionFilter !== "all" ? 1 : 0) + (z.hideWatched ? 1 : 0) + (z.hideShortsShelf ? 1 : 0) + (z.hideMixes ? 1 : 0) + (z.hideMembersOnly ? 1 : 0);
      return `並び: ${z.sortMode} / フィルタ: ${D}件 / NG: ${r}件`;
    }
    case "collapsedSubscriptionDates": {
      const z = Object.entries(g.collapsedSubscriptionDates), r = z.filter(([, D]) => D).length;
      return `${z.length} 日記録（閉: ${r}）`;
    }
    case "subscriptionFolders": {
      const z = g.subscriptionFolders, r = z.folders.reduce((D, w) => D + w.channelKeys.length, 0);
      return `${z.folders.length} フォルダ（${r} 件分類）`;
    }
    case "quickAddPlaylistId":
      return g.quickAddPlaylistEnabled ? g.quickAddPlaylistTitle || g.quickAddPlaylistId || "未選択" : "ボタン非表示";
    case "showSubscriptionStatusLine":
      return g.showSubscriptionStatusLine ? "表示" : "非表示";
    case "tagCollection":
      return `#${g.tagCollection.hashtags.length} 件 / タグ ${g.tagCollection.videoTags.length} 件`;
    case "customNotifications": {
      const z = g.customNotifications;
      return z.enabled ? `チャンネル ${z.channelKeys.length} 件 / キーワード ${z.keywords.length} 件` : "オフ";
    }
    case "hideCreateButton":
      return g.hideCreateButton ? "非表示" : "表示";
    default:
      return "-";
  }
}
function Fh() {
  const [_, g] = be.useState(null), [z, r] = be.useState(""), [D, w] = be.useState(!1), [Q, x] = be.useState(null), F = be.useCallback(async () => {
    const B = await Ev({ type: "KUBEDECK_SYNC_GET_STATUS" });
    B.ok && B.snapshot ? (g(B.snapshot), r(B.snapshot.state.customClientId)) : B.error && x({ kind: "error", text: B.error });
  }, []);
  be.useEffect(() => {
    F();
    const B = Zh((il) => {
      g((_l) => _l && { ..._l, state: il });
    }), Yl = Kh((il) => {
      g((_l) => _l && { ..._l, settings: il });
    });
    return () => {
      B(), Yl();
    };
  }, [F]);
  const tl = async (B, Yl) => {
    w(!0), x(null);
    try {
      const il = await Ev(B);
      if (il.snapshot && (g(il.snapshot), r(il.snapshot.state.customClientId)), il.ok) {
        const _l = il.message ?? Yl;
        _l && x({ kind: "success", text: _l });
      } else
        x({
          kind: "error",
          text: il.error ?? "処理に失敗しました。"
        });
    } finally {
      w(!1);
    }
  }, p = async () => {
    if (_ != null && _.redirectUri)
      try {
        await navigator.clipboard.writeText(_.redirectUri), x({ kind: "success", text: "リダイレクト URI をクリップボードにコピーしました。" });
      } catch {
        x({ kind: "error", text: "コピーに失敗しました。手動で選択してコピーしてください。" });
      }
  };
  if (!_)
    return /* @__PURE__ */ O.jsx("main", { className: "options-container", children: /* @__PURE__ */ O.jsx("p", { className: "options-subtitle", children: "読み込み中..." }) });
  const { state: b, settings: j, redirectUri: El, hasManifestOAuth: zl } = _, Ul = zl || b.customClientId.trim().length > 0;
  return /* @__PURE__ */ O.jsxs("main", { className: "options-container", children: [
    /* @__PURE__ */ O.jsxs("header", { className: "options-header", children: [
      /* @__PURE__ */ O.jsxs("div", { children: [
        /* @__PURE__ */ O.jsx("h1", { className: "options-title", children: "KubeDeck — Google Drive 同期設定" }),
        /* @__PURE__ */ O.jsx("p", { className: "options-subtitle", children: "YouTube 側で共有される再生リストの中身・視聴履歴以外の KubeDeck 設定をすべて Google Drive で共有します。" })
      ] }),
      /* @__PURE__ */ O.jsx("span", { className: `status-badge status-${b.status}`, children: Jh(b.status) })
    ] }),
    Q && /* @__PURE__ */ O.jsx("div", { className: `message-banner ${Q.kind}`, role: "status", children: Q.text }),
    b.lastError && !Q && /* @__PURE__ */ O.jsxs("div", { className: "message-banner error", role: "alert", children: [
      "直近のエラー: ",
      b.lastError
    ] }),
    /* @__PURE__ */ O.jsxs("section", { className: "card", children: [
      /* @__PURE__ */ O.jsx("h2", { children: "同期ステータスと操作" }),
      /* @__PURE__ */ O.jsxs("div", { className: "meta-grid", children: [
        /* @__PURE__ */ O.jsxs("div", { className: "meta-item", children: [
          /* @__PURE__ */ O.jsx("span", { className: "meta-label", children: "最終同期日時" }),
          /* @__PURE__ */ O.jsx("span", { className: "meta-value", children: _v(b.lastSyncedAt) })
        ] }),
        /* @__PURE__ */ O.jsxs("div", { className: "meta-item", children: [
          /* @__PURE__ */ O.jsx("span", { className: "meta-label", children: "ローカル最終更新" }),
          /* @__PURE__ */ O.jsx("span", { className: "meta-value", children: _v(b.localUpdatedAt) })
        ] }),
        /* @__PURE__ */ O.jsxs("div", { className: "meta-item", children: [
          /* @__PURE__ */ O.jsx("span", { className: "meta-label", children: "Drive 上の保存先" }),
          /* @__PURE__ */ O.jsxs("span", { className: "meta-value", children: [
            "アプリ専用領域 / ",
            /* @__PURE__ */ O.jsx("code", { children: Hh })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ O.jsxs("label", { className: "toggle-row", children: [
        /* @__PURE__ */ O.jsxs("div", { children: [
          /* @__PURE__ */ O.jsx("div", { className: "toggle-title", children: "Google Drive 同期を有効にする" }),
          /* @__PURE__ */ O.jsx("div", { className: "toggle-help", children: "同じ Google アカウントを使う別端末・別プロファイルと KubeDeck 設定を共有します。" })
        ] }),
        /* @__PURE__ */ O.jsx(
          "input",
          {
            type: "checkbox",
            checked: b.enabled,
            disabled: D,
            onChange: (B) => {
              tl({
                type: "KUBEDECK_SYNC_UPDATE_CONFIG",
                patch: { enabled: B.target.checked }
              });
            }
          }
        )
      ] }),
      /* @__PURE__ */ O.jsxs("label", { className: "toggle-row", children: [
        /* @__PURE__ */ O.jsxs("div", { children: [
          /* @__PURE__ */ O.jsx("div", { className: "toggle-title", children: "設定変更時に自動同期する" }),
          /* @__PURE__ */ O.jsx("div", { className: "toggle-help", children: "列数や再生リストの並び順・開閉状態を変更すると、3秒後に自動で Google Drive へ保存します。" })
        ] }),
        /* @__PURE__ */ O.jsx(
          "input",
          {
            type: "checkbox",
            checked: b.autoSync,
            disabled: D || !b.enabled,
            onChange: (B) => {
              tl({
                type: "KUBEDECK_SYNC_UPDATE_CONFIG",
                patch: { autoSync: B.target.checked }
              });
            }
          }
        )
      ] }),
      /* @__PURE__ */ O.jsxs("div", { className: "button-row", children: [
        /* @__PURE__ */ O.jsx(
          "button",
          {
            type: "button",
            className: "btn btn-primary",
            disabled: D || !Ul,
            onClick: () => {
              tl({ type: "KUBEDECK_SYNC_NOW", interactive: !0 });
            },
            children: "今すぐ同期"
          }
        ),
        /* @__PURE__ */ O.jsx(
          "button",
          {
            type: "button",
            className: "btn",
            disabled: D || !Ul,
            onClick: () => {
              tl({ type: "KUBEDECK_SYNC_PUSH", interactive: !0 });
            },
            children: "ローカル設定を Drive に保存"
          }
        ),
        /* @__PURE__ */ O.jsx(
          "button",
          {
            type: "button",
            className: "btn",
            disabled: D || !Ul,
            onClick: () => {
              tl({ type: "KUBEDECK_SYNC_PULL", interactive: !0 });
            },
            children: "Drive から設定を復元"
          }
        ),
        /* @__PURE__ */ O.jsx(
          "button",
          {
            type: "button",
            className: "btn btn-danger",
            disabled: D,
            onClick: () => {
              tl({ type: "KUBEDECK_SYNC_SIGN_OUT" });
            },
            children: "連携解除"
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ O.jsxs("section", { className: "card", children: [
      /* @__PURE__ */ O.jsx("h2", { children: "OAuth 2.0 接続設定" }),
      zl ? /* @__PURE__ */ O.jsxs("p", { className: "card-description", children: [
        /* @__PURE__ */ O.jsx("code", { children: "manifest.json" }),
        " の ",
        /* @__PURE__ */ O.jsx("code", { children: "oauth2.client_id" }),
        " が設定されているため、Chrome 拡張機能の標準認証（",
        /* @__PURE__ */ O.jsx("code", { children: "getAuthToken" }),
        "）を使用します。"
      ] }) : /* @__PURE__ */ O.jsxs(O.Fragment, { children: [
        /* @__PURE__ */ O.jsxs("p", { className: "card-description", children: [
          "Google Drive のアプリ専用領域（",
          /* @__PURE__ */ O.jsx("code", { children: rv }),
          "）のみにアクセスします。マイドライブ内の通常ファイルには一切アクセスしません。"
        ] }),
        /* @__PURE__ */ O.jsxs("div", { className: "field-group", children: [
          /* @__PURE__ */ O.jsx("label", { className: "field-label", htmlFor: "kubedeck-client-id", children: "OAuth 2.0 クライアント ID（ウェブアプリケーション）" }),
          /* @__PURE__ */ O.jsxs("div", { className: "input-row", children: [
            /* @__PURE__ */ O.jsx(
              "input",
              {
                id: "kubedeck-client-id",
                type: "text",
                className: "text-input",
                placeholder: "1234567890-xxxx.apps.googleusercontent.com",
                value: z,
                disabled: D,
                onChange: (B) => r(B.target.value)
              }
            ),
            /* @__PURE__ */ O.jsx(
              "button",
              {
                type: "button",
                className: "btn btn-primary",
                disabled: D,
                onClick: () => {
                  tl(
                    {
                      type: "KUBEDECK_SYNC_UPDATE_CONFIG",
                      patch: { customClientId: z }
                    },
                    "クライアント ID を保存しました。"
                  );
                },
                children: "保存"
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ O.jsxs("div", { className: "field-group", children: [
          /* @__PURE__ */ O.jsx("span", { className: "field-label", children: "承認済みリダイレクト URI" }),
          /* @__PURE__ */ O.jsxs("div", { className: "input-row", children: [
            /* @__PURE__ */ O.jsx(
              "input",
              {
                type: "text",
                className: "text-input",
                value: El,
                readOnly: !0
              }
            ),
            /* @__PURE__ */ O.jsx(
              "button",
              {
                type: "button",
                className: "btn",
                onClick: () => {
                  p();
                },
                children: "コピー"
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ O.jsxs("ol", { className: "setup-steps", children: [
          /* @__PURE__ */ O.jsxs("li", { children: [
            "Google Cloud Console で ",
            /* @__PURE__ */ O.jsx("strong", { children: "Google Drive API" }),
            " を有効にします。"
          ] }),
          /* @__PURE__ */ O.jsxs("li", { children: [
            "OAuth 同意画面でスコープ ",
            /* @__PURE__ */ O.jsx("code", { children: rv }),
            " を追加します。"
          ] }),
          /* @__PURE__ */ O.jsx("li", { children: "「ウェブアプリケーション」の OAuth クライアント ID を作成し、上のリダイレクト URI を登録します。" }),
          /* @__PURE__ */ O.jsx("li", { children: "発行されたクライアント ID を貼り付けて「保存」を押し、「Google Drive 同期を有効にする」をオンにします。" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ O.jsxs("section", { className: "card", children: [
      /* @__PURE__ */ O.jsx("h2", { children: "Google Drive で共有する設定" }),
      /* @__PURE__ */ O.jsx("p", { className: "card-description", children: "以下は現在のローカル設定値と、Google Drive に保存・共有される内容の説明です。" }),
      /* @__PURE__ */ O.jsx("ul", { className: "catalog-list", children: jh.map((B) => /* @__PURE__ */ O.jsxs("li", { className: "catalog-item", children: [
        /* @__PURE__ */ O.jsxs("div", { className: "catalog-item-header", children: [
          /* @__PURE__ */ O.jsx("span", { className: "catalog-item-title", children: B.label }),
          /* @__PURE__ */ O.jsx("span", { className: "catalog-item-value", children: wh(B.key, j) })
        ] }),
        /* @__PURE__ */ O.jsx("p", { className: "catalog-item-desc", children: B.description })
      ] }, B.key)) }),
      /* @__PURE__ */ O.jsxs("div", { className: "policy-note", children: [
        /* @__PURE__ */ O.jsx("strong", { children: "開発ポリシー：" }),
        "今後 KubeDeck に新しい独自設定を追加する場合も、YouTube 側で共有される再生リスト中身や視聴履歴を除き、すべてこの同期対象に含めます。"
      ] })
    ] }),
    /* @__PURE__ */ O.jsxs("section", { className: "card", children: [
      /* @__PURE__ */ O.jsx("h2", { children: "Google Drive で共有しないデータ" }),
      /* @__PURE__ */ O.jsx("p", { className: "card-description", children: "以下のデータは Google Drive には送信・保存されません。" }),
      /* @__PURE__ */ O.jsx("ul", { className: "catalog-list", children: Yh.map((B) => /* @__PURE__ */ O.jsxs("li", { className: "catalog-item", children: [
        /* @__PURE__ */ O.jsx("div", { className: "catalog-item-header", children: /* @__PURE__ */ O.jsx("span", { className: "catalog-item-title", children: B.label }) }),
        /* @__PURE__ */ O.jsx("p", { className: "catalog-item-desc", children: B.description })
      ] }, B.key)) })
    ] })
  ] });
}
const Av = document.getElementById("root");
Av && Rh.createRoot(Av).render(
  /* @__PURE__ */ O.jsx(Oh.StrictMode, { children: /* @__PURE__ */ O.jsx(Fh, {}) })
);
