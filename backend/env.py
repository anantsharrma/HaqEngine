"""Environment binding access across Pyodide JS proxies, dicts and objects."""


def env_get(env, name, default=None):
    if env is None:
        return default
    try:
        value = getattr(env, name)
        if value is not None:
            return value
    except Exception:
        pass
    try:
        if isinstance(env, dict):
            value = env.get(name)
            return default if value is None else value
    except Exception:
        pass
    try:
        getter = getattr(env, "get", None)
        if callable(getter):
            try:
                value = getter(name)
            except Exception:
                value = getter(name, default)
            return default if value is None else value
    except Exception:
        pass
    try:
        return env[name]
    except Exception:
        return default
